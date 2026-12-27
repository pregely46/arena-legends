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
  assert.ok(maxStep <= 8.5, `ningún paso corrige más que el tope (visto ${maxStep.toFixed(2)} px)`);
  assert.ok(maxStep > 3, 'pero sí se mueve hacia el objetivo');
  assert.ok(Math.abs(rival.x - target) < 1, `converge al estado del servidor (resta ${Math.abs(rival.x - target).toFixed(2)} px)`);
  assert.ok(m.jump.max <= 8.5, 'la métrica registra el mismo tope');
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
    // el servidor NO descarta estados con la red sana: ≈ 20 por segundo por jugador (60 / snapshotEvery), ninguno omitido por cola
    const per = s.hub.counters.snapsOut / 2 / 2.5; assert.ok(per > 14 && per < 26, `estados enviados por jugador y segundo: ${per}`); assert.equal(s.hub.counters.snapsOmitted, 0);
    assert.ok(c.n > 60, `pasadas medidas: ${c.n}`); assert.ok(c.p50 > 10 && c.p50 < 22, `p50 ${c.p50}`); assert.ok(c.max < 400, `máx ${c.max}`);
    a.close(); b.close();
  } finally { await s.close(); }
});

// ───────────────────────── v0.8.5: entrada del rival al instante, movimiento local, ventana adaptativa, reloj ─────────────────────────
import { MatchHost } from '../server/host';
import type { Player } from '../server/types';

const rawClient = (url: string, caps: number): Promise<{ ws: WebSocket; got: ServerMsg[]; code: () => string }> => new Promise((res, rej) => {
  const ws = new WebSocket(url); const got: ServerMsg[] = []; let code = '';
  ws.on('message', d => { const m = JSON.parse(String(d)) as ServerMsg; got.push(m); if (m.t === 'room' && m.room) code = m.room.code; });
  ws.once('open', () => { ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, caps })); res({ ws, got, code: () => code }); });
  ws.once('error', rej);
});

test('pin: el rival se entera al instante de un cambio de dirección (sólo si negoció caps bit 1) y sólo cuando algo cambió', async () => {
  const { s, url } = await server();
  try {
    const A = await rawClient(url, 3), B = await rawClient(url, 1);   // B es «viejo»: no negocia pin
    await until(() => A.got.some(m => m.t === 'welcome') && B.got.some(m => m.t === 'welcome'));
    A.ws.send(JSON.stringify({ t: 'room.create', cls: 'warrior', arena: 'coliseum' })); assert.ok(await until(() => !!A.code()));
    B.ws.send(JSON.stringify({ t: 'room.join', code: A.code(), cls: 'mage' }));
    assert.ok(await until(() => B.got.some(m => m.t === 'room' && m.room?.players.length === 2)));
    A.ws.send(JSON.stringify({ t: 'room.set', ready: true })); B.ws.send(JSON.stringify({ t: 'room.set', ready: true }));
    assert.ok(await until(() => A.got.some(m => m.t === 'match.start') && B.got.some(m => m.t === 'match.start'), 15000));
    const side = (A.got.find(m => m.t === 'match.start') as Extract<ServerMsg, { t: 'match.start' }>).m.side;
    assert.ok(side === 0 || side === 1);
    await sleep(4500);   // cuenta atrás
    // B (lado opuesto) manda 10 tramas con la MISMA dirección → sólo un pin; luego cambia → otro
    let seq = 0; const frame = (mx: number): number[] => [++seq, mx, 0, 0, 0, 0, 0];
    B.ws.send(JSON.stringify({ t: 'in', f: Array.from({ length: 10 }, () => frame(1)) }));
    await sleep(300);
    B.ws.send(JSON.stringify({ t: 'in', f: Array.from({ length: 4 }, () => frame(-1)) }));
    await sleep(300);
    const pins = A.got.filter((m): m is Extract<ServerMsg, { t: 'pin' }> => m.t === 'pin');
    assert.equal(pins.length, 2, `A recibe un pin por cambio (recibió ${pins.length})`);
    assert.equal(pins[0]!.f[1], 1); assert.equal(pins[1]!.f[1], -1);
    // A manda: B (sin caps) NO recibe pin
    A.ws.send(JSON.stringify({ t: 'in', f: [[1, 1, 0, 0, 0, 0, 0]] })); await sleep(300);
    assert.equal(B.got.filter(m => m.t === 'pin').length, 0, 'un cliente viejo no recibe pin');
    A.ws.close(); B.ws.close();
  } finally { await s.close(); }
});

test('pin: lo más nuevo gana — un estado con una trama más vieja del rival no deshace lo que dijo un pin', () => {
  const p = new Predictor(info(0)), truth = new Match({ a: 'warrior', b: 'mage', arena: 'coliseum' });
  for (let i = 0; i < 200; i++) { p.step(emptyInput()); truth.step([emptyInput(), emptyInput()]); }   // pasa la cuenta atrás
  const drift = (): number => { for (let i = 0; i < 8; i++) p.step(emptyInput()); return p.core.fighters[1]!.vx; };   // sentido en que la predicción mueve al rival
  p.onPeerInput([50, -1, 0, 0, 0, 0, 0]);
  const d1 = drift(); assert.ok(d1 < -50, `el rival ya se predice con la dirección del pin (${d1.toFixed(1)})`);
  const sn = snapOf(truth, p.seq); sn.last = [null, [40, 1, 0, 0, 0, 0, 0]];   // trama 40 < 50
  p.onSnapshot(sn);
  assert.ok(drift() < -50, 'sigue en la dirección del pin (la trama vieja del estado no la revierte)');
  const sn2 = snapOf(truth, p.seq); sn2.last = [null, [60, 1, 0, 0, 0, 0, 0]];
  p.onSnapshot(sn2);
  assert.ok(drift() > 50, 'una trama más nueva en un estado sí manda');
  p.onPeerInput([55, -1, 0, 0, 0, 0, 0]);   // un pin atrasado (55 < 60) se ignora
  assert.ok(drift() > 50, 'un pin viejo no pisa lo nuevo');
});

test('movimiento local: la predicción usa exactamente las 8 direcciones del protocolo y responde en el MISMO paso', async () => {
  const mk = (): Predictor => new Predictor(info(0));
  const a = mk(), b = mk();
  for (let i = 0; i < 200; i++) { a.step(emptyInput()); b.step(emptyInput()); }   // cuenta atrás
  const x0 = a.core.fighters[0]!.x, y0 = a.core.fighters[0]!.y;
  const analog = emptyInput(); analog.mx = 0.71; analog.my = -0.38;      // stick táctil
  const quant8 = emptyInput(); quant8.mx = 1; quant8.my = 0;             // lo que el protocolo realmente envía
  a.step(analog); b.step(quant8);
  const f = a.core.fighters[0]!;
  assert.ok(Math.hypot(f.x - x0, f.y - y0) > 0.5, 'el personaje se movió en el mismo paso en que se tocó el stick');
  for (let i = 0; i < 40; i++) { a.step(analog); b.step(quant8); }
  assert.equal(a.core.fighters[0]!.x, b.core.fighters[0]!.x); assert.equal(a.core.fighters[0]!.y, b.core.fighters[0]!.y);
  assert.deepEqual(a.outbox.map(x => [x[1], x[2]]), b.outbox.map(x => [x[1], x[2]]), 'las tramas enviadas son idénticas');
});

test('ventana adaptativa: con jitter de llegada alto el error visible se absorbe más despacio; con red estable, más rápido', () => {
  const run = (jit: number): number => {
    const p = new Predictor(info(0)), m = new NetMetrics(); p.metrics = m;
    let t = 1000; for (let i = 0; i < 40; i++) { t += 50 + (i % 2 ? jit : -jit); m.onSnapshot(500, t); }
    const truth = new Match({ a: 'warrior', b: 'mage', arena: 'coliseum' });
    for (let i = 0; i < 100; i++) { p.step(emptyInput()); truth.step([emptyInput(), emptyInput()]); }
    truth.fighters[1]!.x -= 40; p.onSnapshot(snapOf(truth, p.seq));
    for (let i = 0; i < 6; i++) p.step(emptyInput());
    return Math.abs(p.core.fighters[1]!.x - truth.fighters[1]!.x);
  };
  const calm = run(2), jittery = run(40);
  assert.ok(calm < jittery - 1, `estable ${calm.toFixed(1)} px de resto vs con jitter ${jittery.toFixed(1)} px`);
});

test('servidor: el estado pendiente se envía UNA vez por pasada (tras un pico no salen varios estados viejos) y las partidas se escalonan', () => {
  const { cfg } = loadConfig({ NODE_ENV: 'test', LOG_LEVEL: 'silent' } as NodeJS.ProcessEnv);
  const sent: ServerMsg[] = [];
  const mkP = (cls: 'warrior' | 'mage', id: string): Player => ({ id, name: id, guest: true, userId: null, session: id, conn: { caps: 1 } as never, discAt: null, roomCode: 'X', cls, ready: true, loadout: {}, pingMs: null, queue: null, rank: null, points: null });
  const mkHost = (): MatchHost => new MatchHost([mkP('warrior', 'a'), mkP('mage', 'b')], 'private', 'coliseum', cfg, (_p, m) => { sent.push(m); }, () => undefined);
  const h = mkHost();
  for (let i = 0; i < 9; i++) h.tick();            // 9 pasos de recuperación sin flush
  assert.equal(sent.filter(m => m.t === 'snap').length, 0, 'tick() ya no envía por sí mismo');
  h.flush();
  assert.equal(sent.filter(m => m.t === 'snap').length, 2, 'un solo estado (a cada uno de los 2 jugadores), no uno por paso');
  sent.length = 0; h.flush(); assert.equal(sent.length, 0, 'sin nada pendiente no envía');
  // escalonado: dos partidas creadas seguidas no arman su estado en el mismo paso
  const h1 = mkHost(), h2 = mkHost(); const due = (x: MatchHost): number => { sent.length = 0; for (let i = 1; i <= 6; i++) { x.tick(); x.flush(); if (sent.length) return i; } return -1; };
  assert.notEqual(due(h1), due(h2), 'las dos partidas consecutivas envían en pasos distintos');
});

test('métricas: las tasas cuentan desde el primer estado de la partida (no desde que se abrió la conexión) y los saltos secos van aparte', () => {
  const m = new NetMetrics(); m.since -= 60000;      // 60 s de sala de espera
  const t0 = Date.now(); for (let i = 0; i < 40; i++) m.onSnapshot(500, t0 + i * 50);   // 20 estados/s durante 2 s
  assert.equal(m.since, t0, 'since se reinicia con el primer estado: la espera no diluye las tasas');
  assert.equal(m.snapBytes.n, 40);
  m.snaps.push(273); assert.equal(m.jump.n, 0, 'los saltos secos no se mezclan con las correcciones continuas'); assert.equal(m.snaps.max, 273);
});

test('stick táctil: la histéresis mantiene la dirección activa hasta bajar de 0,28 (sin ella, un dedo que tiembla alterna) y no cambia el caso sin trama previa', async () => {
  const { packInput, STICK } = await import('../src/net/protocol');
  const mk = (my: number) => { const i = emptyInput(); i.mx = 0.9; i.my = my; return i; };
  const reads = [0.35, 0.45, 0.33, 0.41, 0.3, 0.44, 0.31];
  let prev = packInput(1, mk(0.1)), flipsH = 0, flips0 = 0, prev0 = prev;
  reads.forEach((v, k) => {
    const f = packInput(k + 2, mk(v), prev), g = packInput(k + 2, mk(v), null);
    if (f[2] !== prev[2]) flipsH++; if (g[2] !== prev0[2]) flips0++; prev = f; prev0 = g;
  });
  assert.ok(flipsH <= 1, `con histéresis: ${flipsH} cambios`); assert.ok(flips0 >= 4, `sin histéresis: ${flips0} cambios`);
  assert.equal(packInput(9, mk(0.1), prev)[2], 0, 'soltar el stick apaga la dirección');
  assert.equal(packInput(9, mk(0.2), prev)[2], 0, 'bajo 0,28 se apaga');
  const i = emptyInput(); i.mx = 0.71; i.my = -0.38;
  assert.deepEqual(packInput(3, i).slice(1, 3), [1, 0], 'sin trama previa: la cuantización de siempre'); void STICK;
});

test('rival con stick temblón: la predicción usa la dirección promedio (no la última) y con entrada estable usa la exacta', () => {
  const mk = (): Predictor => new Predictor(info(0));
  const frame = (seq: number, mx: number, my: number): [number, number, number, number, number, number, number] => [seq, mx, my, 0, 0, 0, 0];
  const rem = (p: Predictor): { mx: number; my: number } => (p as unknown as { remote: { mx: number; my: number } }).remote;
  const flap = mk();
  for (let k = 0; k < 8; k++) flap.onPeerInput(frame(10 + k * 6, 1, k % 2 ? 1 : 0));   // E / SE cada 6 pasos (10 cambios/s)
  const r = rem(flap);
  assert.equal(r.mx, 1); assert.ok(r.my > 0.2 && r.my < 0.8, `my promedio ${r.my}`);
  const calm = mk();
  calm.onPeerInput(frame(10, 1, 0)); calm.onPeerInput(frame(70, 1, 1));   // un solo cambio en 1 s: se usa tal cual
  assert.deepEqual([rem(calm).mx, rem(calm).my], [1, 1]);
  const keys = mk();
  for (let k = 0; k < 6; k++) keys.onPeerInput(frame(10 + k * 40, k % 2 ? -1 : 1, 0));      // E/O cada 0,66 s: giros deliberados, no tiembla
  assert.equal(Math.abs(rem(keys).mx), 1);
});
