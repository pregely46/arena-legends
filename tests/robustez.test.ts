/** Robustez de la conexión online (v0.8.1): aviso de «rival desconectado» que no puede quedar pegado, latidos tolerantes y reconexión del cliente. */
import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startServer, Running } from '../server/index';
import { loadConfig } from '../server/config';
import { Bot, sleep, until } from './helpers/onlineBot';
import { OnlineRunner } from '../src/game/onlineRunner';
import { NetClient } from '../src/net/client';
import type { ClassId } from '../src/sim/config';
import { emptyInput } from '../src/sim/match';
import { PROTOCOL_VERSION, packInput, quant, validFrame, whyBad } from '../src/net/protocol';

async function server(over: Record<string, string> = {}): Promise<{ s: Running; url: string }> {
  const { cfg } = loadConfig({ NODE_ENV: 'test', LOG_LEVEL: 'silent', ...over } as NodeJS.ProcessEnv);
  const s = await startServer({ ...cfg, port: 0, host: '127.0.0.1' });
  return { s, url: `ws://127.0.0.1:${s.port}` };
}
const mem = (): { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void } => {
  const m = new Map<string, string>();
  return { getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: k => { m.delete(k); } };
};
async function match(url: string, a: ClassId = 'warrior', b: ClassId = 'mage'): Promise<[Bot, Bot]> {
  const x = new Bot(url, { name: 'Ana', seed: 1, kv: mem() }), y = new Bot(url, { name: 'Beto', seed: 2, kv: mem() });
  await x.connect(); await y.connect();
  x.create(a); assert.ok(await until(() => !!x.room));
  y.join(x.room!.code, b); assert.ok(await until(() => y.room?.players.length === 2));
  x.ready(); y.ready();
  assert.ok(await until(() => !!x.start && !!y.start, 15000));
  return [x, y];
}

test('el estado del rival se reenvía al reanudar: el aviso «rival desconectado» no queda pegado', async () => {
  const { s, url } = await server();
  try {
    const [a, b] = await match(url);
    await sleep(300);
    // B se cae (sin reconexión automática): A ve el aviso
    b.net.close(false);
    assert.ok(await until(() => a.peer === 'dc', 5000), 'A debería ver que B se desconectó');
    // A también pierde la conexión y B vuelve MIENTRAS tanto: el «back» difundido se pierde para A
    a.net.close(false);
    await sleep(150);
    await b.net.connect();
    assert.ok(await until(() => b.resumed, 5000), 'B reanuda su sesión');
    await sleep(300);
    // A vuelve: sin el arreglo seguiría creyendo que B está caído
    await a.net.connect();
    assert.ok(await until(() => a.resumed, 5000), 'A reanuda su sesión');
    assert.ok(await until(() => a.peer === 'back', 5000), 'A debe recibir el estado actual del rival (conectado)');
    [a, b].forEach(x => x.close());
  } finally { await s.close(); }
});

test('al reanudar con el rival realmente caído, se reenvía «dc» con el tiempo restante', async () => {
  const { s, url } = await server({ RECONNECT_GRACE_SEC: '25' });
  try {
    const [a, b] = await match(url);
    await sleep(300);
    a.net.close(false); b.net.close(false);
    await sleep(1200);
    await a.net.connect();
    assert.ok(await until(() => a.peer === 'dc', 5000), 'el rival sigue caído: debe seguir el aviso');
    [a, b].forEach(x => x.close());
  } finally { await s.close(); }
});

test('OnlineRunner: «resumed» limpia un aviso viejo y «dc» respeta el tiempo ya transcurrido', async () => {
  const { s, url } = await server();
  try {
    const [a, b] = await match(url);
    const r = new OnlineRunner(a.pred!, a.net);
    const on = (m: object): void => (r as unknown as { onMsg(m: object): void }).onMsg(m);
    on({ t: 'peer', status: 'dc', side: 1 - a.pred!.side, left: 25 });
    assert.ok(r.peerGone && Date.now() - r.peerGone.since < 500, 'recién caído: sin tiempo transcurrido');
    on({ t: 'peer', status: 'dc', side: 1 - a.pred!.side, left: 10 });
    assert.ok(r.peerGone && Date.now() - r.peerGone.since >= a.net.graceMs - 10000 - 50, 'si ya pasaron 15 s de gracia, se cuenta desde ahí');
    on({ t: 'peer', status: 'back', side: a.pred!.side });
    assert.ok(r.peerGone, 'el «volví» PROPIO no borra el aviso del rival');
    on({ t: 'peer', status: 'back', side: 1 - a.pred!.side });
    assert.equal(r.peerGone, null, 'el «volvió» del rival sí lo borra');
    on({ t: 'peer', status: 'dc', side: 1 - a.pred!.side, left: 25 });
    on({ t: 'resumed', m: {} });
    assert.equal(r.peerGone, null);
    r.destroy(); [a, b].forEach(x => x.close());
  } finally { await s.close(); }
});

/** Cliente crudo que NO contesta a los ping del protocolo (como un navegador con la pestaña congelada o una CPU saturada). */
const mute = (url: string): Promise<WebSocket> => new Promise((res, rej) => {
  const ws = new WebSocket(url, { autoPong: false });
  ws.once('open', () => res(ws)); ws.once('error', rej);
});

test('latidos tolerantes: una conexión muda sobrevive 2 latidos y se corta al tercero', async () => {
  const { s, url } = await server();
  try {
    const ws = await mute(url);
    let closed = false; ws.on('close', () => { closed = true; });
    s.hub.heartbeat();            // ping 1
    s.hub.heartbeat();            // sin respuesta: falla 1
    s.hub.heartbeat();            // falla 2
    await sleep(150);
    assert.equal(closed, false, 'tras 2 latidos sin respuesta sigue abierta (antes se cortaba al segundo)');
    s.hub.heartbeat();            // falla 3 → corta
    assert.ok(await until(() => closed, 3000), 'tras 3 latidos seguidos sin tráfico se corta');
  } finally { await s.close(); }
});

test('latidos: cualquier mensaje (no sólo el pong) prueba que la conexión vive', async () => {
  const { s, url } = await server();
  try {
    const ws = await mute(url);
    let closed = false; ws.on('close', () => { closed = true; });
    for (let i = 0; i < 8; i++) {
      s.hub.heartbeat();
      ws.send(JSON.stringify({ t: 'ping', c: i }));   // tráfico de la aplicación (el cliente real lo hace cada 2 s y envía entradas a 30/s)
      await sleep(60);
    }
    assert.equal(closed, false, 'con tráfico, aunque no haya pong, no se corta');
    assert.equal(s.hub.conns.size, 1);
  } finally { await s.close(); }
});

test('cliente: una conexión «abierta» pero muda se da por muerta y reanuda la sesión', async () => {
  const { s, url } = await server();
  try {
    const kv = mem();
    const c = new NetClient({ url, name: 'Zed', kv });
    await c.connect();
    const first = c.welcome!.session;
    // simula un socket medio muerto: el servidor ya no le contesta (se congela su receptor de mensajes) y pasan >12 s sin tráfico
    const priv = c as unknown as { lastRx: number; revive(ms: number): boolean };
    priv.lastRx = Date.now() - 20000;
    assert.equal(priv.revive(12000), true, 'detecta el silencio');
    assert.ok(await until(() => c.state === 'open' && c.welcome !== null && c.welcome.session === first, 8000), 'reanuda la MISMA sesión');
    assert.equal(priv.revive(12000), false, 'con tráfico reciente no hace nada');
    c.close();
  } finally { await s.close(); }
});

// ───────────────────────── bucle de cierres 1008 tras un corte de red (v0.8.2) ─────────────────────────

test('Predictor.takeOutbox: tras un corte sólo se envía lo reciente y las pulsaciones descartadas no se pierden', async () => {
  const { s, url } = await server();
  try {
    const [a, b] = await match(url);
    a.stop();
    const p = a.pred!;
    p.outbox.length = 0;
    // 300 tramas viejas; sólo en la primera hay un botón pulsado (habilidad 1)
    for (let i = 0; i < 300; i++) { const inp = emptyInput(); if (i === 0) inp.basic = true; p.step(inp); }
    assert.ok(p.outbox.length >= 300);
    const first = p.takeOutbox(12);
    assert.equal(first.length, 12);
    assert.ok(p.outbox.length <= 24, 'quedan a lo sumo NET.maxQueue tramas pendientes');
    const lastSeq = p.seq;
    assert.equal(first[0]![0], lastSeq - 24 + 1, 'se conservan las 24 más recientes');
    const bits = first[0]![3] | first[0]![4];
    assert.ok(bits !== 0, 'el golpe básico de la primera trama descartada quedó fundido en la primera conservada');
    [a, b].forEach(x => x.close());
  } finally { await s.close(); }
});

test('ráfaga tras un corte de red: 480 tramas de golpe no tumban la conexión (antes: cierre 1008 abuse)', async () => {
  const { s, url } = await server();
  try {
    const [a, b] = await match(url);
    a.stop(); b.stop();
    let closeCode = 0; a.net.onMessage(() => undefined);
    const ws = (a.net as unknown as { ws: { addEventListener(t: string, f: (e: { code: number }) => void): void } }).ws;
    ws.addEventListener('close', e => { closeCode = e.code; });
    let seq = 100000;
    for (let m = 0; m < 40; m++) {
      const f: number[][] = [];
      for (let i = 0; i < 12; i++) f.push([seq++, 0, 0, 0, 0, 0, 0]);
      a.net.send({ t: 'in', f } as never);
    }
    await sleep(600);
    assert.equal(closeCode, 0, 'la conexión sigue abierta');
    assert.ok(a.net.isOpen);
    assert.ok(!a.errors.includes('rate_limited'), 'ni siquiera hubo rechazos de tasa');
    [a, b].forEach(x => x.close());
  } finally { await s.close(); }
});

test('bucle 1008: tras ~15 s sin red el cliente reanuda y NO es expulsado por «abuse» ni se queda congelado', async () => {
  const { s, url } = await server();
  try {
    const [a, b] = await match(url);
    a.stop();
    const runner = new OnlineRunner(a.pred!, a.net);
    const codes: number[] = [];
    const hook = (): void => { const ws = (a.net as unknown as { ws: { addEventListener(t: string, f: (e: { code: number }) => void): void } | null }).ws; ws?.addEventListener('close', e => codes.push(e.code)); };
    hook();
    // 15 s de juego SIN conexión: el predictor sigue avanzando y acumulando tramas
    a.net.close(false);
    for (let i = 0; i < 900; i++) runner.advance(1 / 60, null);
    assert.ok(a.pred!.outbox.length > 0);
    // vuelve la red: la sesión se reanuda y el juego sigue en tiempo real durante 5 s
    await a.net.connect(); hook();
    let ack = 0; const side = a.pred!.side;
    a.net.onMessage(m => { if (m.t === 'snap') ack = m.ack[side]; });
    const ack0 = ack;
    const t0 = Date.now(); let last = t0;
    while (Date.now() - t0 < 5000) { const n = Date.now(); runner.advance((n - last) / 1000, null); last = n; await sleep(8); }
    assert.ok(!codes.includes(1008), `no debe cerrarse con 1008 (códigos: ${codes.join(',') || 'ninguno'})`);
    assert.ok(a.net.isOpen, 'la conexión sigue abierta');
    assert.ok(!a.errors.includes('rate_limited'), `sin rechazos de tasa (errores: ${a.errors.join(',')})`);
    assert.ok(ack > ack0 + 60, 'el servidor sigue consumiendo las entradas del jugador (no queda congelado)');
    runner.destroy(); [a, b].forEach(x => x.close());
  } finally { await s.close(); }
});

// ───────────────────────── v0.8.3: bad_message con el joystick táctil (stick analógico) ─────────────────────────

test('packInput: el stick analógico táctil se cuantiza a 8 direcciones y la trama siempre es válida', () => {
  for (const [mx, my] of [[0.7, -0.3], [0.39, 0.41], [-0.99, 0.5], [0, 0], [1, 1], [-0.2, 0.95], [NaN, 0.5]] as [number, number][]) {
    const inp = emptyInput(); inp.mx = mx; inp.my = my; inp.ax = NaN;
    const f = packInput(1, inp);
    assert.ok(validFrame(f), `trama válida para (${mx}, ${my}): ${JSON.stringify(f)}`);
    assert.deepEqual([f[1], f[2]], [quant(mx), quant(my)]);
  }
  const i = emptyInput(); i.mx = 0.7; i.my = -0.3;
  assert.deepEqual(packInput(1, i).slice(1, 3), [1, 0]);
});

test('whyBad: el log dice qué campo falló (tipo, largo, campo) sin volcar el contenido', () => {
  const bad = JSON.stringify({ t: 'in', f: [[1, 0.7, 0, 0, 0, 0, 0]] });
  const w = whyBad(bad);
  assert.match(w, /t=in/); assert.match(w, /campo mx/); assert.match(w, /largo \d+/);
  assert.ok(!w.includes('0.7,') && !w.includes('[['), 'no vuelca la trama entera');
  assert.match(whyBad('no es json'), /JSON inválido/);
  assert.match(whyBad(JSON.stringify({ t: 'zzz' })), /t=zzz/);
});

test('hello repetido en una conexión ya autenticada: se responde welcome y NO suma strikes', async () => {
  const { s, url } = await server();
  try {
    const ws = await new Promise<WebSocket>((res, rej) => { const w = new WebSocket(url); w.once('open', () => res(w)); w.once('error', rej); });
    const got: string[] = []; let code = 0;
    ws.on('message', d => { try { const j = JSON.parse(String(d)) as { t: string; code?: string }; got.push(j.t + (j.code ?? '')); } catch { /* */ } });
    ws.on('close', c => { code = c; });
    for (let i = 0; i < 20; i++) ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, name: 'Ana' }));
    await sleep(500);
    assert.equal(code, 0, 'la conexión sigue abierta');
    assert.ok(got.filter(x => x.startsWith('welcome')).length >= 2, 'responde welcome');
    assert.ok(!got.some(x => x.startsWith('err')), `sin errores: ${got.join(',')}`);
    ws.close();
  } finally { await s.close(); }
});

test('iPhone: stick táctil analógico + corte de varios segundos + reanudación: sin bad_message ni 1008 y el rival ve moverse al jugador', async () => {
  const { s, url } = await server();
  try {
    const [a, b] = await match(url, 'warrior', 'warrior');
    a.stop(); b.stop();
    const ra = new OnlineRunner(a.pred!, a.net), rb = new OnlineRunner(b.pred!, b.net);
    const codes: number[] = [];
    type W = { addEventListener(t: string, f: (e: { code: number }) => void): void } | null;
    const hook = (): void => { (a.net as unknown as { ws: W }).ws?.addEventListener('close', e => codes.push(e.code)); };
    hook();
    const stick = (): ReturnType<typeof emptyInput> => { const i = emptyInput(); i.mx = 0.71; i.my = -0.38; return i; };   // vector típico de stickVector
    const pump = async (ms: number, withA: boolean): Promise<void> => {
      const t0 = Date.now(); let last = t0;
      while (Date.now() - t0 < ms) { const n = Date.now(); const dt = (n - last) / 1000; last = n; if (withA) ra.advance(dt, stick()); rb.advance(dt, null); await sleep(8); }
    };
    await pump(2500, true);
    const mid = b.pred!.core.fighters[a.pred!.side]!; const x1 = mid.x, y1 = mid.y;
    assert.ok(Math.hypot(x1 - a.pred!.core.fighters[1 - a.pred!.side]!.x, 0) >= 0);
    // corte de red de 6 s: A sigue «jugando» localmente
    a.net.close(false);
    const t0 = Date.now(); let last = t0;
    while (Date.now() - t0 < 6000) { const n = Date.now(); const dt = (n - last) / 1000; last = n; ra.advance(dt, stick()); rb.advance(dt, null); await sleep(8); }
    await a.net.connect(); hook();
    await pump(4000, true);
    assert.ok(!codes.includes(1008), `sin cierre 1008 (códigos: ${codes.join(',') || 'ninguno'})`);
    assert.ok(a.net.isOpen && b.net.isOpen);
    assert.deepEqual(a.errors.filter(e => e !== 'resume_failed'), [], 'el servidor no rechazó nada');
    const after = b.pred!.core.fighters[a.pred!.side]!;
    assert.ok(Math.hypot(after.x - x1, after.y - y1) > 5, 'el rival ve moverse al jugador táctil (no queda quieto)');
    ra.destroy(); rb.destroy(); [a, b].forEach(x => x.close());
  } finally { await s.close(); }
});
