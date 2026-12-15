import test from 'node:test';
import assert from 'node:assert/strict';
import { FIGHTER_IDS } from '../src/sim/config';
import { KV, newProfile } from '../src/meta/profile';
import { Progress, applyMatch, cleanName, equip, loadProgress, newProgress, sanitizeProgress, saveProgress, PROGRESS_KEY } from '../src/meta/progress';
import { XP_CFG, levelInfo, masteryInfo, matchXp, xpForLevel, xpToNext } from '../src/meta/xp';
import { CHALLENGE_DEFS, advancePeriod, dayKey, generatePeriod, nextReset, rollPeriod, weekKey } from '../src/meta/challenges';
import { ACHIEVEMENTS } from '../src/meta/achievements';
import { COSMETICS, DEFAULTS, metUnlocks } from '../src/meta/cosmetics';
import { exportBackup, parseBackup } from '../src/meta/backup';
import type { MatchSummary } from '../src/meta/types';

const NOW = new Date(2026, 11, 15, 12, 0, 0).getTime();
let n = 0;
const ms = (o: Partial<MatchSummary> = {}): MatchSummary => ({ id: 'm' + ++n, mode: 'casual', ranked: false, player: 'warrior', rival: 'mage', diff: 'normal', arena: 'coliseum', winner: 0, time: 60, dealt: 400, taken: 200, interrupts: 0, ultInterrupts: 0, dodges: 0, bigDodges: 0, projFired: 0, projHit: 0, meleeThrown: 8, meleeHit: 5, hpFrac: 0.6, ...o });
const mem = (): KV & { d: Record<string, string> } => { const d: Record<string, string> = {}; return { d, getItem: k => d[k] ?? null, setItem: (k, v) => { d[k] = v; } }; };
const fresh = (): { p: ReturnType<typeof newProfile>; g: Progress } => ({ p: newProfile(), g: newProgress(NOW) });

test('XP: curva de 100 niveles creciente y consistente', () => {
  assert.equal(XP_CFG.maxLevel, 100); assert.equal(levelInfo(0).level, 1); assert.equal(xpForLevel(1), 0);
  for (let l = 1; l < 99; l++) assert.ok(xpToNext(l + 1) >= xpToNext(l), `nivel ${l}`);
  assert.equal(levelInfo(xpForLevel(2)).level, 2); assert.equal(levelInfo(xpForLevel(2) - 1).level, 1);
  assert.equal(levelInfo(xpForLevel(100)).level, 100); assert.equal(levelInfo(1e9).level, 100); assert.equal(levelInfo(1e9).maxed, true);
  assert.ok(xpToNext(1) < xpToNext(50), 'los primeros niveles son rápidos');
  const i = levelInfo(xpForLevel(10) + 10); assert.equal(i.level, 10); assert.equal(i.into, 10); assert.ok(i.frac > 0 && i.frac < 1);
  assert.ok(xpForLevel(100) / 70 > 300 && xpForLevel(100) / 70 < 2000, 'nivel 100 = cientos de partidas');
});
test('XP por partida: base, victoria, clasificatoria, tope y abandono', () => {
  const base = { result: 'W' as const, ranked: false, diff: 'easy' as const, time: 30, abandoned: false, firstOfClassToday: false };
  assert.equal(matchXp(base).total, 70); assert.ok(matchXp({ ...base, ranked: true }).total > 70);
  assert.ok(matchXp({ ...base, result: 'L' }).total < 70 && matchXp({ ...base, result: 'L' }).total > 0);
  assert.equal(matchXp({ ...base, abandoned: true }).total, 0);
  assert.ok(matchXp({ ...base, time: 1e6, ranked: true, diff: 'hard', firstOfClassToday: true }).total <= XP_CFG.cap);
});
test('maestría: niveles 1..20 con coste creciente', () => {
  assert.equal(masteryInfo(0).level, 1); assert.equal(masteryInfo(40).level, 2); assert.equal(masteryInfo(39).level, 1); assert.equal(masteryInfo(1e6).level, 20); assert.equal(masteryInfo(1e6).maxed, true);
});
test('applyMatch: XP, maestría, estadísticas, historial', () => {
  const { p, g } = fresh();
  const r = applyMatch(p, g, ms(), NOW);
  assert.equal(r.duplicate, false); assert.ok(r.xp.total >= 70); assert.equal(g.xp, r.xp.total); assert.equal(p.played, 1); assert.equal(p.history[0].xp, r.xp.matchXp);
  assert.equal(r.mastery.cls, 'warrior'); assert.ok(g.mastery.warrior.xp > 0); assert.equal(g.mastery.mage.xp, 0); assert.equal(g.mastery.warrior.bestStreak, 1);
});
test('applyMatch es idempotente: la misma partida no da nada dos veces (recarga, error de interfaz, reintento)', () => {
  const { p, g } = fresh(); const m = ms({ ranked: true, mode: 'ranked', diff: 'easy' });
  const a = applyMatch(p, g, m, NOW);
  const snap = JSON.stringify([p, g]);
  const b = applyMatch(p, g, m, NOW + 5), c = applyMatch(p, g, m, NOW + 9);
  assert.equal(b.duplicate, true); assert.equal(c.duplicate, true); assert.equal(b.xp.total, 0);
  assert.equal(JSON.stringify([p, g]), snap, 'el estado no cambia');
  assert.equal(a.outcome.delta, 25);
});
test('idempotencia aunque se recargue desde el almacenamiento', () => {
  const s = mem(); const { p, g } = fresh(); const m = ms();
  applyMatch(p, g, m, NOW); saveProgress(s, g);
  const g2 = loadProgress(s, p, NOW);
  const r = applyMatch(p, g2, m, NOW + 100);
  assert.equal(r.duplicate, true); assert.equal(g2.xp, g.xp);
});
test('abandono: derrota, sin XP, sin avance de retos ni logros', () => {
  const { p, g } = fresh(); p.points = 200;
  const r = applyMatch(p, g, ms({ ranked: true, mode: 'ranked', abandoned: true, winner: 1, dodges: 99, interrupts: 99 }), NOW);
  assert.equal(r.outcome.result, 'L'); assert.ok(r.outcome.delta < 0); assert.equal(r.xp.total, 0); assert.equal(g.xp, 0); assert.equal(r.challenges.length, 0); assert.equal(r.achievements.length, 0);
  assert.equal(g.daily.items.every(i => i.value === 0), true);
  assert.equal(applyMatch(p, g, ms({ id: 'm' + n, abandoned: true, winner: 1, ranked: true }), NOW).duplicate, true);
});
test('subida de nivel: se informan los niveles y se desbloquean recompensas por nivel', () => {
  const { p, g } = fresh(); g.xp = xpForLevel(5) - 10;
  const r = applyMatch(p, g, ms(), NOW);
  assert.ok(r.xp.levels.includes(5), JSON.stringify(r.xp.levels)); assert.ok(r.cosmetics.includes('ti_gladiator') && r.cosmetics.includes('av_sword'), r.cosmetics.join());
  assert.ok(g.owned.includes('ti_gladiator'));
});
test('logros: primera victoria, perfecta, vida baja, esquiva y interrupción de definitiva; cada uno una sola vez', () => {
  const { p, g } = fresh();
  const r1 = applyMatch(p, g, ms({ taken: 0, hpFrac: 1 }), NOW);
  assert.ok(r1.achievements.includes('firstWin') && r1.achievements.includes('flawless'));
  const r2 = applyMatch(p, g, ms({ hpFrac: 0.08, ultInterrupts: 1, bigDodges: 1 }), NOW + 1);
  for (const id of ['lowHpWin', 'interruptUlt', 'dodgeBig']) assert.ok(r2.achievements.includes(id), id);
  const r3 = applyMatch(p, g, ms({ taken: 0, hpFrac: 1 }), NOW + 2);
  assert.ok(!r3.achievements.includes('firstWin') && !r3.achievements.includes('flawless'));
  assert.equal(Object.keys(g.ach).length, new Set(Object.keys(g.ach)).size);
  assert.ok(g.xp > 0);
});
test('logros: rachas, victorias, diez victorias con cada clase', () => {
  const { p, g } = fresh();
  let got: string[] = [];
  for (let i = 0; i < 10; i++) got = got.concat(applyMatch(p, g, ms({ player: 'mage' }), NOW + i).achievements);
  assert.ok(got.includes('streak3') && got.includes('streak10') && got.includes('wins10') && got.includes('master_mage'));
  assert.ok(!g.ach.master_warrior);
  assert.ok(ACHIEVEMENTS.length >= 25 && ACHIEVEMENTS.length <= 40, String(ACHIEVEMENTS.length));
  for (const c of FIGHTER_IDS) assert.ok(ACHIEVEMENTS.some(a => a.id === `master_${c}`));
  assert.equal(new Set(ACHIEVEMENTS.map(a => a.id)).size, ACHIEVEMENTS.length);
});
test('logro de rango: llegar a Oro lo desbloquea; el primer ascenso también', () => {
  const { p, g } = fresh(); p.points = 990; p.bestPoints = 990;
  const r = applyMatch(p, g, ms({ ranked: true, mode: 'ranked', diff: 'easy' }), NOW);
  assert.ok(r.outcome.promoted);
  assert.ok(r.achievements.includes('rankGold') && r.achievements.includes('firstRankUp') && r.achievements.includes('firstRanked'));
});
test('retos: generación determinista, tres por periodo, renovación diaria y semanal', () => {
  const a = generatePeriod('daily', dayKey(NOW)), b = generatePeriod('daily', dayKey(NOW));
  assert.deepEqual(a, b); assert.equal(a.items.length, 3); assert.equal(new Set(a.items.map(i => i.id)).size, 3);
  assert.notDeepEqual(generatePeriod('daily', '2026-12-16').items.map(i => i.id + i.cls), a.items.map(i => i.id + i.cls));
  const w = generatePeriod('weekly', weekKey(NOW)); assert.equal(w.items.length, 3); assert.ok(w.items.every(i => CHALLENGE_DEFS.find(d => d.id === i.id)!.scope === 'weekly'));
  assert.equal(weekKey(NOW), '2026-12-14'); assert.equal(new Date(nextReset('weekly', NOW)).getDay(), 1); assert.ok(nextReset('daily', NOW) > NOW && nextReset('daily', NOW) - NOW <= 864e5);
  const r1 = rollPeriod(a, 'daily', NOW + 10), r2 = rollPeriod(a, 'daily', NOW + 864e5 + 10);
  assert.equal(r1, a); assert.notEqual(r2.key, a.key);
  assert.equal(rollPeriod(r2, 'daily', NOW), r2, 'cambiar el reloj hacia atrás no da retos nuevos');
});
test('retos: avanzan sólo con partidas reales y dan XP una vez al completarse', () => {
  const p = { key: 'k', items: [{ id: 'win', value: 0, done: false }, { id: 'dodge', value: 0, done: false }, { id: 'winAs', cls: 'mage' as const, value: 0, done: false }] };
  const ev = { result: 'W' as const, ranked: false, cls: 'warrior' as const, diff: 'easy' as const, arena: 'ruins', dodges: 5, interrupts: 0, dealt: 100, hpFrac: 1 };
  assert.equal(advancePeriod(p, 'daily', ev).length, 0); assert.equal(p.items[0].value, 1); assert.equal(p.items[1].value, 5); assert.equal(p.items[2].value, 0, 'otra clase: no avanza');
  const done = advancePeriod(p, 'daily', { ...ev, cls: 'mage' });
  assert.deepEqual(done.map(d => d.id).sort(), ['dodge', 'winAs']);
  assert.equal(advancePeriod(p, 'daily', { ...ev, cls: 'mage' }).length === 1 && p.items[0].done, true); // 3.ª victoria
  assert.equal(advancePeriod(p, 'daily', ev).length, 0, 'completados no repiten');
});
test('retos semanales de «distintos»: todas las clases y las tres arenas no cuentan repeticiones', () => {
  const p = { key: 'k', items: [{ id: 'wAllClasses', value: 0, done: false }, { id: 'wArenas', value: 0, done: false }] };
  const ev = { result: 'W' as const, ranked: false, cls: 'warrior' as const, diff: 'easy' as const, arena: 'ruins', dodges: 0, interrupts: 0, dealt: 0, hpFrac: 1 };
  advancePeriod(p, 'weekly', ev); advancePeriod(p, 'weekly', ev);
  assert.equal(p.items[0].value, 1); assert.equal(p.items[1].value, 1);
  for (const c of FIGHTER_IDS) advancePeriod(p, 'weekly', { ...ev, cls: c, arena: c.length % 2 ? 'coliseum' : 'sanctuary' });
  assert.equal(p.items[0].done, true); assert.equal(p.items[1].done, true);
});
test('retos completados en una partida suman su XP y el contador de logros', () => {
  const { p, g } = fresh(); g.daily = { key: g.daily.key, items: [{ id: 'play', value: 1, done: false }, { id: 'win', value: 0, done: false }, { id: 'dodge', value: 0, done: false }] };
  const r = applyMatch(p, g, ms(), NOW);
  assert.equal(r.challenges.length, 1); assert.equal(r.challenges[0].id, 'play'); assert.ok(r.xp.total >= r.xp.matchXp + 40);
  assert.equal(g.counters.challenges, 1);
});
test('cosméticos: datos válidos, valores por defecto equipados, sólo se equipa lo desbloqueado', () => {
  const { p, g } = fresh();
  assert.equal(new Set(COSMETICS.map(c => c.id)).size, COSMETICS.length);
  for (const k of Object.keys(DEFAULTS) as (keyof typeof DEFAULTS)[]) assert.ok(g.owned.includes(DEFAULTS[k]), k);
  assert.equal(equip(g, 'ti_legend'), false); assert.equal(g.equipped.title, 'ti_rookie');
  p.bestPoints = 3000; for (const id of metUnlocks(p, g)) if (!g.owned.includes(id)) g.owned.push(id);
  assert.equal(equip(g, 'ti_legend'), true); assert.equal(g.equipped.title, 'ti_legend');
  for (const t of ['ti_gladiator', 'ti_veteran', 'ti_champion', 'ti_legend', 'ti_guardian', 'ti_elite', 'ti_shadow']) assert.ok(COSMETICS.some(c => c.id === t), t);
  assert.ok(COSMETICS.filter(c => c.kind === 'tone').every(c => c.art.hue! >= 190 && c.art.hue! <= 245), 'los tonos del jugador siguen siendo azules');
});
test('cosméticos de maestría y de rango se desbloquean con eventos reales', () => {
  const { p, g } = fresh(); g.mastery.archer.xp = 4000;
  assert.ok(metUnlocks(p, g).includes('ti_elite'));
  assert.ok(!metUnlocks(p, g).includes('ti_shadow'));
  assert.ok(!metUnlocks(p, g).includes('ti_legend'));
});
test('nombre del jugador: se limpia y se limita', () => {
  assert.equal(cleanName('  Ana   María  '), 'Ana María'); assert.equal(cleanName('x'.repeat(40)).length, 16); assert.equal(cleanName('<b>Hola</b>'), 'bHola/b'); assert.equal(cleanName(5), ''); assert.equal(cleanName('a\u0000b\n'), 'ab');
});
test('guardado de la progresión: ida y vuelta, copia de seguridad y recuperación de datos dañados', () => {
  const s = mem(); const { p, g } = fresh();
  applyMatch(p, g, ms(), NOW); saveProgress(s, g);
  applyMatch(p, g, ms(), NOW + 1); saveProgress(s, g);
  assert.deepEqual(loadProgress(s, p, NOW), g);
  s.d[PROGRESS_KEY] = '{"v":1,"xp":';
  const q = loadProgress(s, p, NOW);
  assert.ok(q.xp > 0 && q.xp < g.xp, 'usa la copia anterior');
  assert.ok(s.d[PROGRESS_KEY + '.corrupt']);
  for (const bad of ['', 'null', '[]', '"x"', '{"v":9}', '{"v":1,"xp":"mucho","mastery":5,"ach":{"zzz":1},"owned":["nada"],"equipped":{"title":"ti_legend"}}']) {
    const t = mem(); t.d[PROGRESS_KEY] = bad; const z = loadProgress(t, newProfile(), NOW);
    assert.equal(z.v, 1); assert.ok(Number.isFinite(z.xp)); assert.equal(z.equipped.title, 'ti_rookie'); assert.deepEqual(z.ach, {});
  }
  assert.equal(loadProgress(null, newProfile(), NOW).xp, 0);
});
test('copia de seguridad exportar/importar: ida y vuelta y rechazo de archivos inválidos o alterados', () => {
  const { p, g } = fresh(); applyMatch(p, g, ms(), NOW); g.name = 'Ana';
  const text = exportBackup({ profile: p, progress: g, settings: { lang: 'es' } }, NOW);
  const r = parseBackup(text, NOW);
  assert.ok(r.ok); if (r.ok) { assert.deepEqual(r.body.profile, p); assert.equal(r.body.progress.name, 'Ana'); assert.deepEqual(r.body.settings, { lang: 'es' }); }
  assert.deepEqual(parseBackup('{{{'), { ok: false, error: 'json' });
  assert.deepEqual(parseBackup('{"app":"otro"}'), { ok: false, error: 'app' });
  assert.deepEqual(parseBackup(JSON.stringify({ app: 'arena-legends', format: 99 })), { ok: false, error: 'format' });
  assert.deepEqual(parseBackup(JSON.stringify({ app: 'arena-legends', format: 1, body: {} })), { ok: false, error: 'empty' });
  const tampered = text.replace('"xp": ' + g.xp, '"xp": 99999'); assert.notEqual(tampered, text);
  assert.deepEqual(parseBackup(tampered), { ok: false, error: 'checksum' });
  assert.deepEqual(parseBackup('x'.repeat(3_000_000)), { ok: false, error: 'size' });
});
test('sanitizeProgress nunca devuelve valores fuera de rango', () => {
  const g = sanitizeProgress({ v: 1, xp: -50, name: 'N'.repeat(99), mastery: { warrior: { xp: 1e99, streak: -3 } }, counters: { flawlessWins: 'x', 'bad key!': 3 }, daily: { key: 'k', items: [{ id: 'win', value: 99, done: false }, { id: 'nope', value: 1 }] } }, NOW);
  assert.equal(g.xp, 0); assert.equal(g.name.length, 16); assert.ok(g.mastery.warrior.xp <= 1e7 && g.mastery.warrior.streak === 0);
  assert.equal(g.counters.flawlessWins, 0); assert.equal(g.counters['bad key!'], undefined);
  assert.equal(g.daily.items.length, 1); assert.equal(g.daily.items[0].value, 3); assert.equal(g.daily.items[0].done, true);
});
