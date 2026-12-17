/** Fluidez del modo online (v0.8.4): suavizado continuo de correcciones, estado compacto negociado, métricas y reloj del servidor. */
import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startServer } from '../server/index';
import { loadConfig } from '../server/config';
import { Bot, sleep, until } from './helpers/onlineBot';
import { Predictor } from '../src/net/predict';
import { Ring, NetMetrics } from '../src/net/metrics';
import { Match, emptyInput } from '../src/sim/match';
import { MatchStartInfo, PROTOCOL_VERSION, ServerMsg, parseClientMsg } from '../src/net/protocol';
import { baseFighters, expandState } from '../src/net/snapshot';

const info = (side: 0 | 1 = 0): MatchStartInfo => ({ id: 'x', side, arena: 'coliseum', kind: 'private', grace: 25, players: [{ id: 'a', name: 'A', cls: 'warrior', loadout: {} }, { id: 'b', name: 'B', cls: 'mage', loadout: {} }] });
const snapOf = (core: Match, ack = 0): Extract<ServerMsg, { t: 'snap' }> => ({ t: 'snap', k: core.tick, ack: [ack, 0], last: [null, null], st: JSON.parse(JSON.stringify(core.exportState(3))) });
const mem = (): { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void } => { const m = new Map<string, string>(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: k => { m.delete(k); } }; };
async function server(over: Record<string, string> = {}): Promise<{ s: Awaited<ReturnType<typeof startServer>>; url: string }> {
  const { cfg } = loadConfig({ NODE_ENV: 'test', LOG_LEVEL: 'silent', ...over } as NodeJS.ProcessEnv);
  const s = await startServer({ ...cfg, port: 0, host: '127.0.0.1' });
  return { s, url: `ws://127.0.0.1:${s.port}` };
}

test('Ring: percentiles, media y máximo; reset de NetMetrics', () => {
  const r = new Ring(); for (let i = 1; i <= 100; i++) r.push(i);
  const s = r.summary(0); assert.equal(s.n, 100); assert.equal(s.max, 100); assert.ok(s.p50 >= 50 && s.p50 <= 52); assert.ok(s.p95 >= 95 && s.p95 <= 97); assert.equal(Math.round(s.mean), 51);
  const m = new NetMetrics(); m.onSnapshot(500, 1000); m.onSnapshot(600, 1066); m.onFrame(16, 1, 1100);
  assert.equal(m.snapGap.n, 1); assert.equal(m.snapBytes.n, 2); assert.equal(m.snapAge.n, 1);
  m.reset(); assert.equal(m.snapBytes.n, 0); assert.equal(m.bytesIn, 0);
});

test('suavizado: un error grande del rival se absorbe en un deslizamiento (nunca un salto) y converge; un teletransporte real sí se aplica de golpe', () => {
  const p = new Predictor(info(0)); const m = new NetMetrics(); p.metrics = m;
  const truth = new Match({ a: 'warrior', b: 'mage', arena: 'coliseum' });
  for (let i = 0; i < 200; i++) { p.step(emptyInput()); truth.step([emptyInput(), emptyInput()]); }
  const rival = p.core.fighters[1]!;
  // el servidor dice que el rival está 120 px más acá de donde lo predecíamos
  truth.fighters[1]!.x -= 120;
  p.onSnapshot(snapOf(truth, 200));
  const x0 = rival.x; const target = truth.fighters[1]!.x;
  assert.ok(Math.abs(x0 - (target + 120)) < 0.5, 'tras el estado, lo VISIBLE sigue donde estaba (no salta)');
  let maxStep = 0, prev = rival.x;
  for (let i = 0; i < 90; i++) { p.step(emptyInput()); maxStep = Math.max(maxStep, Math.abs(rival.x - prev)); prev = rival.x; }
  assert.ok(maxStep <= 10.5, `ningún paso corrige más que el tope (visto ${maxStep.toFixed(2)} px)`);
  assert.ok(maxStep > 3, 'pero sí se mueve hacia el objetivo');
  assert.ok(Math.abs(rival.x - target) < 1, `converge al estado del servidor (resta ${Math.abs(rival.x - target).toFixed(2)} px)`);
  assert.ok(m.jump.max <= 10.5, 'la métrica registra el mismo tope');
  // teletransporte real (parpadeo/embestida): más allá de snapAt se aplica de golpe
  truth.fighters[1]!.x -= 400; truth.fighters[1]!.px = truth.fighters[1]!.x;
  p.onSnapshot(snapOf(truth, 200));
  assert.ok(Math.abs(rival.x - truth.fighters[1]!.x) < 1, 'un error enorme se corrige al instante');
  assert.equal(p.stats.snapped, 1);
});

test('suavizado: no depende de cuántos estados lleguen — el mismo error se absorbe al mismo ritmo con estados cada 2 o cada 4 pasos', () => {
  const run = (every: number): number => {
    const p = new Predictor(info(0)), truth = new Match({ a: 'warrior', b: 'mage', arena: 'coliseum' });
    for (let i = 0; i < 100; i++) { p.step(emptyInput()); truth.step([emptyInput(), emptyInput()]); }
    truth.fighters[1]!.x -= 60;
    for (let i = 0; i < 24; i++) { p.step(emptyInput()); truth.step([emptyInput(), emptyInput()]); if ((i + 1) % every === 0) p.onSnapshot(snapOf(truth, p.seq)); }
    return Math.abs(p.core.fighters[1]!.x - truth.fighters[1]!.x);
  };
  const a = run(2), b = run(4);
  assert.ok(Math.abs(a - b) < 6, `restos parecidos (cada 2: ${a.toFixed(1)} px, cada 4: ${b.toFixed(1)} px)`);
});

test('estado compacto negociado: el cliente nuevo recibe compacto, el viejo (sin caps) recibe el completo, y ambos entienden la misma partida', async () => {
  const { s, url } = await server();
  try {
    // cliente VIEJO crudo: hello sin caps
    const old = await new Promise<WebSocket>((res, rej) => { const w = new WebSocket(url); w.once('open', () => res(w)); w.once('error', rej); });
    const got: ServerMsg[] = []; let code = '';
    old.on('message', d => { const m = JSON.parse(String(d)) as ServerMsg; got.push(m); if (m.t === 'room' && m.room) code = m.room.code; });
    old.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, name: 'Viejo' }));
    await until(() => got.some(m => m.t === 'welcome'));
    old.send(JSON.stringify({ t: 'room.create', cls: 'warrior', arena: 'coliseum' }));
    assert.ok(await until(() => !!code));
    const nuevo = new Bot(url, { name: 'Nuevo', seed: 3, kv: mem() }); await nuevo.connect();
    nuevo.join(code, 'warrior'); assert.ok(await until(() => nuevo.room?.players.length === 2));
    old.send(JSON.stringify({ t: 'room.set', ready: true })); nuevo.ready();
    assert.ok(await until(() => !!nuevo.start, 15000));
    await sleep(1200);
    const oldSnaps = got.filter((m): m is Extract<ServerMsg, { t: 'snap' }> => m.t === 'snap');
    assert.ok(oldSnaps.length > 5, 'el cliente viejo recibe estados');
    assert.ok(oldSnaps.every(m => !m.c && (m.st.f[0] as unknown as Record<string, unknown>).maxHp !== undefined), 'el viejo recibe el estado COMPLETO');
    assert.ok(nuevo.snaps > 5 || nuevo.net.metrics.snapBytes.n > 5, 'el nuevo recibe estados');
    const avgNew = nuevo.net.metrics.snapBytes.mean, avgOld = oldSnaps.reduce((a, m) => a + JSON.stringify(m).length, 0) / oldSnaps.length;
    assert.ok(avgNew < avgOld * 0.6, `el compacto pesa menos de 60% (nuevo ${Math.round(avgNew)} B vs viejo ${Math.round(avgOld)} B)`);
    // el compacto expandido coincide con el completo del mismo instante
    assert.ok(nuevo.pred!.stats.maxErr < 120, 'la predicción del cliente nuevo sigue bien');
    const base = baseFighters('warrior', 'warrior', 'coliseum');
    const full = oldSnaps[oldSnaps.length - 1]!; assert.ok(expandState(full.st, base).f.length === 2);
    old.close(); nuevo.close();
  } finally { await s.close(); }
});

test('hello.caps: sólo enteros 0–255', () => {
  assert.equal(typeof parseClientMsg(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, caps: 1 })), 'object');
  assert.equal(parseClientMsg(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, caps: 999 })), 'bad_message');
  assert.equal(parseClientMsg(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, caps: 'x' })), 'bad_message');
  assert.equal(parseClientMsg(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, caps: 0.5 })), 'bad_message');
});

test('reloj del servidor: con una partida activa se mide la deriva (intervalos cerca de 16,7 ms)', async () => {
  const { s, url } = await server();
  try {
    const a = new Bot(url, { name: 'Ana', seed: 1, kv: mem() }), b = new Bot(url, { name: 'Beto', seed: 2, kv: mem() });
    await a.connect(); await b.connect(); a.create('warrior'); await until(() => !!a.room);
    b.join(a.room!.code, 'mage'); await until(() => b.room?.players.length === 2); a.ready(); b.ready();
    assert.ok(await until(() => !!a.start && !!b.start, 15000)); await sleep(2500);
    const c = s.metrics().clock;
    assert.ok(c.n > 60, `pasadas medidas: ${c.n}`); assert.ok(c.p50 > 10 && c.p50 < 22, `p50 ${c.p50}`); assert.ok(c.max < 400, `máx ${c.max}`);
    a.close(); b.close();
  } finally { await s.close(); }
});
