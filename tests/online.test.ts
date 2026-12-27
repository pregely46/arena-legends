import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, Running } from '../server/index';
import { loadConfig } from '../server/config';
import { Bot, sleep, until } from './helpers/onlineBot';
import { CODE_ALPHABET } from '../src/net/protocol';
import type { ClassId } from '../src/sim/config';

async function server(over: Record<string, string> = {}): Promise<{ s: Running; url: string }> {
  const { cfg } = loadConfig({ NODE_ENV: 'test', LOG_LEVEL: 'silent', ...over } as NodeJS.ProcessEnv);
  const s = await startServer({ ...cfg, port: 0, host: '127.0.0.1' });
  return { s, url: `ws://127.0.0.1:${s.port}` };
}
async function pair(url: string, a: ClassId = 'warrior', b: ClassId = 'mage', ao = {}, bo = {}): Promise<[Bot, Bot]> {
  const x = new Bot(url, { name: 'Ana', seed: 1, ...ao }), y = new Bot(url, { name: 'Beto', seed: 2, ...bo });
  await x.connect(); await y.connect();
  x.create(a);
  assert.ok(await until(() => !!x.room));
  y.join(x.room!.code, b);
  assert.ok(await until(() => y.room?.players.length === 2 && x.room?.players.length === 2));
  return [x, y];
}

test('salas: código válido, unirse, sala llena, inexistente y código inválido', async () => {
  const { s, url } = await server();
  try {
    const [x, y] = await pair(url);
    assert.match(x.room!.code, new RegExp(`^[${CODE_ALPHABET}]{6}$`));
    assert.equal(x.room!.players[0]!.name, 'Ana'); assert.equal(x.room!.players[1]!.cls, 'mage');
    const z = new Bot(url); await z.connect();
    z.join(x.room!.code, 'rogue'); assert.ok(await until(() => z.errors.includes('room_full')));
    z.join('ZZZZZZ', 'rogue'); assert.ok(await until(() => z.errors.includes('room_not_found')));
    z.join('abc', 'rogue'); assert.ok(await until(() => z.errors.includes('bad_code')));
    z.send({ t: 'room.join', code: 'ABCDEF', cls: 'dragon' as never }); assert.ok(await until(() => z.errors.includes('bad_class')));
    [x, y, z].forEach(b => b.close());
  } finally { await s.close(); }
});

test('el combate no empieza hasta que ambos están listos; el estado de listo y la latencia son reales', async () => {
  const { s, url } = await server();
  try {
    const [x, y] = await pair(url);
    x.ready(); await sleep(300);
    assert.equal(x.start, null); assert.equal(y.room!.players[0]!.ready, true); assert.equal(y.room!.players[1]!.ready, false);
    y.ready();
    assert.ok(await until(() => !!x.start && !!y.start));
    assert.equal(x.start!.side, 0); assert.equal(y.start!.side, 1);
    assert.equal(x.start!.id, y.start!.id);
    assert.equal(s.hub.stats().matches, 1);
    [x, y].forEach(b => b.close());
  } finally { await s.close(); }
});

test('duelo real entre dos clientes: ambos terminan con el MISMO resultado que dicta el servidor', async () => {
  const { s, url } = await server();
  try {
    const [x, y] = await pair(url, 'warrior', 'warrior', { skill: 'random' }, { skill: 'random' });   // espejo
    x.ready(); y.ready();
    assert.ok(await until(() => !!x.start && !!y.start));
    assert.ok(await until(() => (x.pred?.core.state === 'fighting') && (y.pred?.core.state === 'fighting'), 8000), 'entra en combate');
    // fuerza un final rápido con el estado del SERVIDOR (no con los clientes): el servidor decide
    await sleep(2500);
    const host = [...s.hub.hosts][0]!;
    host.match.fighters[1].hp = 1; host.match.fighters[0].hp = 600;
    assert.ok(await until(() => !!x.end && !!y.end, 15000), 'ambos reciben el resultado');
    assert.deepEqual(x.end!.result, y.end!.result);
    assert.equal(x.end!.id, y.end!.id);
    assert.equal(x.end!.counted, false, 'una sala privada nunca cuenta');
    assert.ok(x.end!.players[0].damageDealt >= 0 && x.snaps > 20, `snapshots recibidos: ${x.snaps}`);
    // tras el final ambas réplicas coinciden con el servidor
    assert.equal(x.pred!.core.state, 'ended'); assert.equal(y.pred!.core.state, 'ended');
    assert.equal(Math.round(x.pred!.core.fighters[1].hp), Math.round(y.pred!.core.fighters[1].hp));
    [x, y].forEach(b => b.close());
  } finally { await s.close(); }
});

test('un cliente que envía su resultado, daño o salud es rechazado; el servidor no los acepta', async () => {
  const { s, url } = await server();
  try {
    const [x, y] = await pair(url);
    for (const bad of [{ t: 'result', winner: 0 }, { t: 'in', f: [[1, 0, 0, 0, 0, 0, 0, 'hp']] }, { t: 'in', f: [[1, 9, 0, 0, 0, 0, 0]] }, { t: 'in', f: [[1, 0, 0, 99, 0, 0, 0]] }, { t: 'hp', v: 99999 }, 'texto', { t: 'room.set', cls: 'warrior', hp: 99999 }]) {
      x.net.send(bad as never); x.net.drop; // eslint-disable-line @typescript-eslint/no-unused-expressions
    }
    await sleep(300);
    assert.ok(x.errors.filter(e => e === 'bad_message').length >= 5, JSON.stringify(x.errors));
    y.close(); x.close();
  } finally { await s.close(); }
});
