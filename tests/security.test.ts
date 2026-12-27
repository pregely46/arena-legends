/**
 * Seguridad del servidor online (v0.8): origen del WebSocket, mensajes inválidos / enormes / en ráfaga, resultados falsificados,
 * velocidades imposibles, cosméticos ajenos, adivinación de códigos y filtración de secretos. Servidor REAL en modo producción.
 * Límite honesto: son pruebas de los vectores previstos; no demuestran que el sistema sea «imposible de hackear».
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import WebSocket from 'ws';
import { startServer, Running } from '../server/index';
import { loadConfig } from '../server/config';
import { Bot, sleep, until } from './helpers/onlineBot';
import { PROTOCOL_VERSION } from '../src/net/protocol';

const ORIGIN = 'https://pregely46.github.io';
async function prod(over: Record<string, string> = {}): Promise<{ s: Running; url: string }> {
  const { cfg, errors } = loadConfig({ NODE_ENV: 'production', ALLOWED_ORIGINS: ORIGIN, LOG_LEVEL: 'silent', ...over } as NodeJS.ProcessEnv);
  assert.deepEqual(errors, []);
  const s = await startServer({ ...cfg, port: 0, host: '127.0.0.1' });
  return { s, url: `ws://127.0.0.1:${s.port}` };
}
/** Abre un socket crudo (como un atacante que no usa nuestro cliente). */
function raw(url: string, origin?: string): Promise<{ ws: WebSocket; msgs: Record<string, unknown>[]; closed: () => number | null }> {
  return new Promise((res, rej) => {
    const ws = new WebSocket(url, origin ? { headers: { origin } } : {}); const msgs: Record<string, unknown>[] = []; let code: number | null = null;
    ws.on('message', d => msgs.push(JSON.parse(String(d)))); ws.on('close', c => { code = c; });
    ws.on('open', () => res({ ws, msgs, closed: () => code })); ws.on('error', rej);
  });
}
const hello = (ws: WebSocket, extra: Record<string, unknown> = {}): void => ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, ...extra }));

test('origen: sólo el sitio autorizado puede abrir el WebSocket en producción', async () => {
  const { s, url } = await prod();
  try {
    await assert.rejects(raw(url, 'https://sitio-malicioso.example'), 'otro origen: rechazado');
    await assert.rejects(raw(url), 'sin origen en producción: rechazado');
    await assert.rejects(raw(url, ORIGIN + '.evil.example'), 'origen parecido: rechazado');
    const ok = await raw(url, ORIGIN); hello(ok.ws);
    assert.ok(await until(() => ok.msgs.some(m => m.t === 'welcome'), 3000)); ok.ws.close();
  } finally { await s.close(); }
});

test('mensajes inválidos, enormes o en ráfaga no tumban el servidor y se frenan', async () => {
  const { s, url } = await prod();
  try {
    const a = await raw(url, ORIGIN);
    a.ws.send('esto no es json'); a.ws.send(JSON.stringify({ t: 'hello', v: 'x' })); a.ws.send('[]'); a.ws.send(JSON.stringify({ t: '__proto__' }));
    assert.ok(await until(() => a.msgs.filter(m => m.t === 'err').length >= 3, 3000), 'cada basura recibe un error estable');
    a.ws.send('x'.repeat(20000));                                          // más grande que el máximo
    await sleep(300);
    const b = await raw(url, ORIGIN); hello(b.ws); await until(() => b.msgs.some(m => m.t === 'welcome'), 3000);
    for (let i = 0; i < 600; i++) b.ws.send(JSON.stringify({ t: 'ping', c: i }));       // ráfaga
    assert.ok(await until(() => b.closed() !== null || b.msgs.some(m => m.code === 'rate_limited'), 5000), 'la ráfaga se frena o se corta');
    const c = await raw(url, ORIGIN); hello(c.ws);
    assert.ok(await until(() => c.msgs.some(m => m.t === 'welcome'), 3000), 'el servidor sigue atendiendo a los demás');
    [a, b, c].forEach(x => x.ws.close());
  } finally { await s.close(); }
});

test('el cliente no puede mandar resultados, daño, vida ni recompensas', async () => {
  const { s, url } = await prod({ ALLOW_NO_ORIGIN: '1' });
  try {
    const x = new Bot(url, { name: 'Ana', seed: 1 }), y = new Bot(url, { name: 'Beto', seed: 2 });
    await x.connect(); await y.connect();
    x.create('warrior'); await until(() => !!x.room); y.join(x.room!.code, 'mage'); await until(() => y.room?.players.length === 2);
    x.ready(); y.ready(); await until(() => !!x.start && !!y.start);
    // intentos de falsificar: ninguno es un mensaje válido del protocolo
    const forged = [{ t: 'end', e: { result: { winner: 0 } } }, { t: 'result', winner: 0 }, { t: 'damage', to: 1, n: 9999 }, { t: 'hp', v: 99999 }, { t: 'reward', coins: 99999 },
      { t: 'snap', st: { f: [] } }, { t: 'match.start', m: {} }, { t: 'api', id: 1, op: 'shop.buy', a: { item: 'x', price: 0 } }];
    for (const m of forged) x.net.send(m as never);
    assert.ok(await until(() => x.errors.length >= forged.length - 1, 3000));
    assert.ok(!x.end && !y.end, 'la partida sigue: nadie ganó por mandar un mensaje');
    // «api» de invitado: sin cuenta no hay tienda ni progreso
    const r = await x.api('shop.buy', { item: 'cualquiera', op: 'op-12345678' });
    assert.equal(r?.ok, false); assert.equal(r?.code, 'auth_required');
    x.close(); y.close();
  } finally { await s.close(); }
});

test('entradas imposibles son rechazadas (velocidad, mira y cadencia inventadas)', async () => {
  const { s, url } = await prod({ ALLOW_NO_ORIGIN: '1' });
  try {
    const a = await raw(url); hello(a.ws); await until(() => a.msgs.some(m => m.t === 'welcome'), 3000);
    const bad = [[1, 5, 0, 0, 0, 0, 0], [1, 0, 99, 0, 0, 0, 0], [1, 0, 0, 255, 0, 0, 0], [1, 0, 0, 0, 1 << 30, 0, 0], [1, 0, 0, 0, 0, 1e9, 0], [1, 0, 0, 0, 0, 0, 'x'], [-1, 0, 0, 0, 0, 0, 0], [1, 0, 0]];
    let n = 0; for (const f of bad) { a.ws.send(JSON.stringify({ t: 'in', f: [f] })); n++; }
    assert.ok(await until(() => a.msgs.filter(m => m.t === 'err').length >= Math.min(n, 4), 3000), 'tramas fuera de rango: error y descarte');
    a.ws.send(JSON.stringify({ t: 'in', f: Array.from({ length: 50 }, (_, i) => [i + 1, 0, 0, 0, 0, 0, 0]) }));   // 50 tramas de golpe
    assert.ok(await until(() => a.msgs.some(m => m.t === 'err'), 2000));
    a.ws.close();
  } finally { await s.close(); }
});

test('cosméticos no poseídos no se muestran (invitados sólo ven lo básico) y no cambian estadísticas', async () => {
  const { s, url } = await prod({ ALLOW_NO_ORIGIN: '1' });
  try {
    const x = new Bot(url, { name: 'Ana' }); await x.connect();
    x.create('warrior', 'coliseum', { look: 'look_warrior_royal', weapon: 'wp_warrior_axe', ring: 'rg_dorado', avatar: 'av_inventado', title: '<script>' });
    assert.ok(await until(() => !!x.room) || x.errors.includes('bad_cosmetics'));
    const lo = x.room?.players[0]?.loadout ?? {};
    assert.ok(!lo.look && !lo.weapon && !lo.avatar && !lo.title, 'nada de lo pedido se acepta sin poseerlo: ' + JSON.stringify(lo));
    x.close();
  } finally { await s.close(); }
});

test('adivinar códigos de sala se frena y no revela salas ajenas', async () => {
  const { s, url } = await prod({ ALLOW_NO_ORIGIN: '1' });
  try {
    const host = new Bot(url, { name: 'Host' }); await host.connect(); host.create('mage'); await until(() => !!host.room);
    const g = new Bot(url, { name: 'Intruso' }); await g.connect();
    for (let i = 0; i < 14; i++) { g.join('ZZZZ' + String(i).padStart(2, '2'), 'rogue'); await sleep(30); }
    assert.ok(await until(() => g.errors.includes('rate_limited'), 3000), 'tras 8 fallos se frena');
    g.join(host.room!.code, 'rogue'); await sleep(300);
    assert.ok(!g.room, 'ni el código correcto sirve mientras está frenado');
    assert.ok(!g.errors.includes('room_started') && !JSON.stringify(g.errors).includes(host.room!.code), 'los errores no filtran datos');
    host.close(); g.close();
  } finally { await s.close(); }
});

test('token falso con servidor sin cuentas: auth_invalid (nunca entra como otra persona)', async () => {
  const { s, url } = await prod({ ALLOW_NO_ORIGIN: '1' });
  try {
    const a = await raw(url); hello(a.ws, { token: 'tok-00000000-0000-4000-8000-000000000000' });
    assert.ok(await until(() => a.msgs.some(m => m.t === 'err' && m.code === 'auth_invalid'), 3000));
    assert.ok(!a.msgs.some(m => m.t === 'welcome'));
    a.ws.close();
  } finally { await s.close(); }
});

test('límites de conexiones: por IP y totales', async () => {
  const { s, url } = await prod({ ALLOW_NO_ORIGIN: '1', MAX_CONN_PER_IP: '3', MAX_CONNECTIONS: '10' });
  try {
    const socks = []; for (let i = 0; i < 3; i++) socks.push(await raw(url));
    const extra = await raw(url); await sleep(300);
    assert.ok(extra.msgs.some(m => m.code === 'too_many_connections') || extra.closed() !== null, 'la 4.ª conexión desde la misma IP se rechaza');
    [...socks, extra].forEach(x => x.ws.close());
  } finally { await s.close(); }
});

test('el /health no filtra secretos ni datos de jugadores y /metrics no existe en producción', async () => {
  const { s } = await prod({ SUPABASE_URL: 'https://abcdefghij.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_PUBLICA', SUPABASE_SECRET_KEY: 'sb_secret_PRIVADA_NO_FILTRAR' });
  try {
    const h = await (await fetch(`http://127.0.0.1:${s.port}/health`)).text();
    assert.ok(!h.includes('sb_secret') && !h.includes('PRIVADA') && !h.includes('abcdefghij'), h);
    assert.equal((await fetch(`http://127.0.0.1:${s.port}/metrics`)).status, 404);
  } finally { await s.close(); }
});

test('configuración inválida falla con mensajes claros y sin imprimir valores secretos', () => {
  const r = loadConfig({ NODE_ENV: 'production', SUPABASE_URL: 'http://malo', SUPABASE_SECRET_KEY: 'sb_secret_NO_IMPRIMIR', MAX_CONNECTIONS: 'abc' } as NodeJS.ProcessEnv);
  assert.ok(r.errors.length >= 3); assert.ok(!JSON.stringify(r.errors).includes('NO_IMPRIMIR'));
  assert.ok(r.errors.some(e => e.includes('ALLOWED_ORIGINS')));
});

test('el HTML publicado no contiene claves privadas', () => {
  const f = new URL('../dist/index.html', import.meta.url);
  if (!existsSync(f)) return;                                      // sin compilar: nada que revisar
  const html = readFileSync(f, 'utf8');
  for (const bad of ['sb_secret_', 'service_role', 'SUPABASE_SECRET_KEY', 'eyJhbGciOiJIUzI1NiIs']) assert.ok(!html.includes(bad), 'aparece «' + bad + '» en dist/index.html');
});
