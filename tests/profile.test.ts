import test from 'node:test';
import assert from 'node:assert/strict';
import { applyResult, loadProfile, MatchInput, newProfile, nextRank, previewDelta, rankOf, saveProfile, sanitizeProfile, RANKS, PROFILE_KEY, KV } from '../src/game/profile';
import { DIFF_CAP, LEGEND_MIN, matchesToReach, migrateRating, pointsDelta, rankInfo, recommendedDiff } from '../src/meta/ranks';

const mi = (o: Partial<MatchInput> = {}): MatchInput => ({ id: 'm' + Math.random(), ranked: true, player: 'warrior', rival: 'mage', diff: 'easy', winner: 0, time: 60, dealt: 500, taken: 300, interrupts: 1, projFired: 0, projHit: 0, meleeThrown: 10, meleeHit: 6, ...o });
const mem = (): KV & { d: Record<string, string> } => { const d: Record<string, string> = {}; return { d, getItem: k => d[k] ?? null, setItem: (k, v) => { d[k] = v; } }; };

test('rangos: umbrales exactos 0/500/1000/1500/2000/2500/3000', () => {
  const t: [number, string][] = [[0, 'bronze'], [499, 'bronze'], [500, 'silver'], [999, 'silver'], [1000, 'gold'], [1499, 'gold'], [1500, 'platinum'], [1999, 'platinum'], [2000, 'diamond'], [2499, 'diamond'], [2500, 'master'], [2999, 'master'], [3000, 'legend'], [9000, 'legend']];
  for (const [r, n] of t) assert.equal(rankOf(r).id, n, String(r));
  assert.equal(RANKS.length, 7); assert.equal(nextRank(3500), null); assert.equal(nextRank(500)!.id, 'gold'); assert.equal(LEGEND_MIN, 3000);
});
test('divisiones III · II · I en los cinco primeros rangos; Maestro y Leyenda sin división', () => {
  const t: [number, string][] = [[0, 'bronze-3'], [166, 'bronze-3'], [167, 'bronze-2'], [332, 'bronze-2'], [333, 'bronze-1'], [499, 'bronze-1'], [500, 'silver-3'], [2000, 'diamond-3'], [2499, 'diamond-1'], [2500, 'master'], [3000, 'legend']];
  for (const [r, n] of t) assert.equal(rankInfo(r).tag, n, String(r));
  const i = rankInfo(100); assert.equal(i.next!.min, 167); assert.ok(i.frac > 0 && i.frac < 1);
  assert.equal(rankInfo(499).next!.index, 1); assert.equal(rankInfo(499).next!.division, 3);
  assert.equal(rankInfo(5000).next, null); assert.equal(rankInfo(5000).frac, 1);
  assert.equal(rankInfo(-5).tag, 'bronze-3');
});
test('puntos: victoria +25, derrota −15, empate 0, nunca negativos', () => {
  assert.equal(pointsDelta(0, 'easy', 'W'), 25); assert.equal(pointsDelta(300, 'easy', 'L'), -15); assert.equal(pointsDelta(300, 'easy', 'D'), 0);
  assert.equal(pointsDelta(5, 'easy', 'L'), -5); assert.equal(pointsDelta(0, 'easy', 'L'), 0);
  assert.ok(Math.abs(pointsDelta(2600, 'hard', 'L')) > Math.abs(pointsDelta(300, 'easy', 'L')), 'arriba cuesta más perder');
  const [w, l] = previewDelta(300, 'easy'); assert.equal(w, 25); assert.equal(l, -15);
});
test('la dificultad recomendada depende del rango', () => {
  assert.equal(recommendedDiff(100), 'easy'); assert.equal(recommendedDiff(700), 'easy'); assert.equal(recommendedDiff(1100), 'normal'); assert.equal(recommendedDiff(1600), 'normal');
  assert.equal(recommendedDiff(2100), 'hard'); assert.equal(recommendedDiff(3100), 'hard');
});
test('farmear la IA fácil o normal no lleva a los rangos altos; sólo la difícil llega a Leyenda', () => {
  const cap = (diff: 'easy' | 'normal' | 'hard'): number => { const p = newProfile(); for (let i = 0; i < 3000; i++) applyResult(p, mi({ diff, id: 'f' + i })); return p.points; };
  const e = cap('easy'), n = cap('normal'), h = cap('hard');
  assert.ok(e <= DIFF_CAP.easy + 25 && rankOf(e).id === 'gold', `fácil ${e}`);
  assert.ok(n <= DIFF_CAP.normal + 25 && rankOf(n).id === 'diamond', `normal ${n}`);
  assert.equal(rankOf(h).id, 'legend', `difícil ${h}`);
});
test('contra una IA más débil que la del rango ya no da puntos; contra una más fuerte, más', () => {
  assert.equal(pointsDelta(1200, 'easy', 'W'), 0); assert.equal(pointsDelta(300, 'normal', 'W'), 30); assert.equal(pointsDelta(1200, 'hard', 'W'), 30); assert.ok(pointsDelta(1200, 'hard', 'L') > pointsDelta(1200, 'normal', 'L'));
});
test('llegar a Leyenda es un reto: cientos de partidas incluso ganando la mayoría', () => {
  assert.ok(matchesToReach(0, LEGEND_MIN, 0.65) > 150, 'con 65 % de victorias');
  assert.ok(matchesToReach(0, LEGEND_MIN, 0.5) > 400, 'con 50 % de victorias');
  assert.equal(matchesToReach(0, LEGEND_MIN, 0.4), Infinity, 'con 40 % no se llega');
});
test('ascenso, ascenso de división y descenso se informan', () => {
  const p = newProfile(); p.points = 490;
  const o = applyResult(p, mi());
  assert.equal(o.promoted, true); assert.equal(o.rankAfter.rank.id, 'silver'); assert.ok(o.delta > 0);
  p.points = 150;
  const d = applyResult(p, mi());
  assert.equal(d.promoted, false); assert.equal(d.divisionUp, true); assert.equal(d.rankAfter.division, 2);
  p.points = 505;
  const o2 = applyResult(p, mi({ winner: 1 }));
  assert.equal(o2.demoted, true); assert.equal(o2.rankAfter.rank.id, 'bronze');
  p.points = 170;
  const d2 = applyResult(p, mi({ winner: 1 }));
  assert.equal(d2.divisionDown, true && d2.rankAfter.division === 3);
});
test('no se registra dos veces la misma partida', () => {
  const p = newProfile(); const m = mi({ id: 'x1' });
  const a = applyResult(p, m); const b = applyResult(p, m);
  assert.equal(a.duplicate, false); assert.equal(b.duplicate, true); assert.equal(b.delta, a.delta);
  assert.equal(p.played, 1); assert.equal(p.history.length, 1); assert.equal(p.wins, 1);
});
test('casual cuenta en estadísticas pero no mueve los puntos', () => {
  const p = newProfile(); applyResult(p, mi({ ranked: false }));
  assert.equal(p.points, 0); assert.equal(p.played, 1); assert.equal(p.rankedPlayed, 0);
});
test('rachas, mejores puntos, historial acotado a 100', () => {
  const p = newProfile();
  for (let i = 0; i < 3; i++) applyResult(p, mi());
  assert.equal(p.streak, 3); applyResult(p, mi({ winner: 1 })); assert.equal(p.streak, -1); assert.equal(p.bestStreak, 3);
  assert.ok(p.bestPoints >= p.points);
  for (let i = 0; i < 130; i++) applyResult(p, mi());
  assert.equal(p.history.length, 100); assert.ok(p.recent.length <= 80);
  assert.ok(p.played > 100, 'las estadísticas acumuladas no se recortan');
});
test('guardar y cargar conserva todo; datos dañados → perfil válido', () => {
  const s = mem(); const p = newProfile(); applyResult(p, mi({ id: 'a' })); applyResult(p, mi({ id: 'b', winner: 1 }));
  assert.equal(saveProfile(s, p), true);
  const q = loadProfile(s); assert.deepEqual(q, p);
  for (const bad of ['{{{', 'null', '[]', '"x"', '{"v":3,"points":"abc","history":[1,null,{"id":5}]}', '{"v":1}']) {
    s.d[PROFILE_KEY] = bad; delete s.d[PROFILE_KEY + '.bak']; const z = loadProfile(s);
    assert.equal(z.v, 3); assert.ok(Number.isFinite(z.points) && z.points >= 0); assert.ok(Array.isArray(z.history));
  }
  assert.equal(loadProfile(null).points, 0);
});
test('recuperación: si el guardado principal se daña se usa la copia anterior y lo dañado se aparta', () => {
  const s = mem(); const p = newProfile();
  applyResult(p, mi({ id: 'a' })); saveProfile(s, p);
  applyResult(p, mi({ id: 'b' })); saveProfile(s, p);   // ahora .bak = tras 1 partida, principal = tras 2
  s.d[PROFILE_KEY] = '{"v":3,"points":'; // corrupto a medias
  const q = loadProfile(s);
  assert.equal(q.played, 1, 'recupera la copia');
  assert.equal(s.d[PROFILE_KEY + '.corrupt'], '{"v":3,"points":');
});
test('valores fuera de rango o con tipos erróneos se corrigen', () => {
  const z = sanitizeProfile({ v: 3, points: 1e12, played: -5, wins: 'x', byClass: { warrior: { played: 'q' } }, history: [{ id: 'z', player: 'warrior', rival: 'mage', diff: 'hard', result: 'W' }, { id: 'q', player: 'orc', rival: 'mage', diff: 'hard', result: 'W' }] });
  assert.ok(z.points <= 9999); assert.equal(z.played, 0); assert.equal(z.wins, 0); assert.equal(z.byClass.warrior.played, 0); assert.equal(z.history.length, 1);
});
test('migra estadísticas v0.1 sin ranking', () => {
  const s = mem(); s.d['arenaLegends.stats.v1'] = JSON.stringify({ played: 7, wins: 4, losses: 2, draws: 1, damageDealt: 900, byClass: { warrior: { played: 7, wins: 4, losses: 2, draws: 1, damage: 900 } } });
  const p = loadProfile(s); assert.equal(p.played, 7); assert.equal(p.points, 0); assert.equal(p.byClass.warrior.wins, 4);
});
test('migra el perfil v0.5 (rating) conservando estadísticas y sin tocar el guardado viejo', () => {
  const s = mem();
  const old = { v: 2, rating: 1450, bestRating: 1500, played: 30, wins: 18, losses: 10, draws: 2, rankedPlayed: 20, rankedWins: 12, rankedLosses: 8, rankedDraws: 0, streak: 2, bestStreak: 5, damageDealt: 9000, damageTaken: 7000, totalTime: 1800, fastestWin: 22, interrupts: 4, projFired: 20, projHit: 9, meleeThrown: 50, meleeHit: 30,
    byClass: { warrior: { played: 30, wins: 18, losses: 10, draws: 2, damage: 9000 } }, byDifficulty: { easy: { played: 5, wins: 5 }, normal: { played: 20, wins: 11 }, hard: { played: 5, wins: 2 } },
    history: [{ id: 'h1', t: 5, ranked: true, player: 'warrior', rival: 'mage', diff: 'normal', result: 'W', dealt: 300, taken: 100, time: 50, before: 1440, after: 1450 }, { id: 'h2', t: 4, ranked: false, player: 'mage', rival: 'rogue', diff: 'easy', result: 'L', dealt: 10, taken: 100, time: 30, before: 1440, after: 1440 }], recent: ['h1', 'h2'] };
  s.d['arenaLegends.profile.v2'] = JSON.stringify(old);
  const p = loadProfile(s);
  assert.equal(p.v, 3); assert.equal(p.played, 30); assert.equal(p.wins, 18); assert.equal(p.bestStreak, 5); assert.equal(p.rankedWins, 12); assert.equal(p.byDifficulty.normal.wins, 11);
  assert.equal(p.history.length, 2); assert.deepEqual(p.recent, ['h1', 'h2']);
  assert.ok(p.points > 700 && p.points < 1500, `1450 viejo ≈ Oro: ${p.points}`); assert.ok(p.bestPoints >= p.points);
  assert.equal(s.d['arenaLegends.profile.v2'], JSON.stringify(old), 'el guardado v0.5 queda intacto');
});
test('migración de la valoración: lineal por tramos, 0 si nunca jugó clasificatorias', () => {
  assert.equal(migrateRating(1000, 0), 0); assert.equal(migrateRating(1000, 5), 500); assert.equal(migrateRating(1300, 5), 1000); assert.equal(migrateRating(1150, 5), 750);
  assert.equal(migrateRating(2500, 5), 3000); assert.equal(migrateRating(0, 1), 0); assert.equal(rankOf(migrateRating(2300, 9)).id, 'master');
  assert.ok(migrateRating(900, 3) < 500);
});

// ------------------------------------------------------------------ abandono de clasificatorias (v0.3)
import { abandonCost, abandonInput, clearPending, loadPending, resolvePending, sanitizePending, savePending, PENDING_KEY } from '../src/game/profile';

const fakeKV = (): { getItem(k: string): string | null; setItem(k: string, v: string): void; m: Map<string, string> } => {
  const m = new Map<string, string>();
  return { m, getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } };
};
const pend = { id: 'abc', player: 'warrior' as const, rival: 'mage' as const, diff: 'easy' as const, startedAt: 1_000_000 };

test('abandonar una clasificatoria cuenta como derrota y resta puntos', () => {
  const p = newProfile();
  p.points = 100;
  const o = applyResult(p, abandonInput(pend, 20));
  assert.equal(o.result, 'L');
  assert.ok(o.delta < 0, 'resta puntos');
  assert.equal(p.rankedLosses, 1); assert.equal(p.losses, 1); assert.equal(p.wins, 0);
  assert.equal(p.history[0].abandoned, true);
  assert.equal(o.delta, -15);
});
test('abandono: aunque se indique ganador 0, sigue siendo derrota', () => {
  const p = newProfile();
  const o = applyResult(p, { ...abandonInput(pend, 5), winner: 0 });
  assert.equal(o.result, 'L');
});
test('el abandono no se registra dos veces (mismo id) ni tras un resultado normal', () => {
  const p = newProfile();
  applyResult(p, abandonInput(pend, 5));
  const r1 = p.points;
  const o2 = applyResult(p, abandonInput(pend, 5));
  assert.equal(o2.duplicate, true); assert.equal(p.points, r1); assert.equal(p.played, 1);
  const q = newProfile();
  applyResult(q, { ...abandonInput(pend, 60), abandoned: false, winner: 0 });
  const rq = q.points;
  assert.equal(applyResult(q, abandonInput(pend, 61)).duplicate, true); assert.equal(q.points, rq);
});
test('abandonar nunca baja la valoración de 0', () => {
  const p = newProfile(); p.points = 3;
  applyResult(p, abandonInput(pend, 1));
  assert.ok(p.points >= 0);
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
  p.points = 200;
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
  const r = p.points;
  savePending(kv, pend);   // quedó sin borrar por un cierre justo después de registrar
  assert.equal(resolvePending(kv, p), null);
  assert.equal(p.points, r); assert.equal(p.played, 1);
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
