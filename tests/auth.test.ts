import test from 'node:test';
import assert from 'node:assert/strict';
import { Auth, validEmail, validPassword } from '../src/net/auth';

/** Almacenamiento y red simulados: sin Supabase real. */
const kv = (): { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void; m: Map<string, string> } => {
  const m = new Map<string, string>();
  return { m, getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: k => { m.delete(k); } };
};
const UID = '11111111-1111-4111-8111-111111111111';
const resp = (status: number, body: unknown): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const tokenBody = (n = 1, ttl = 3600): unknown => ({ access_token: 'a' + n, refresh_token: 'r' + n, expires_in: ttl, user: { id: UID } });

test('validaciones de correo y contraseña', () => {
  assert.ok(validEmail('ana@example.com')); assert.ok(!validEmail('ana@')); assert.ok(!validEmail('a b@c.com')); assert.ok(!validEmail('x'.repeat(130) + '@a.com'));
  assert.ok(validPassword('12345678')); assert.ok(!validPassword('1234567')); assert.ok(!validPassword('x'.repeat(73)));
});

test('inicio de sesión: guarda sólo tokens (nunca la contraseña) y usa la clave pública', async () => {
  const store = kv(); const seen: { url: string; key: string | null; body: string }[] = [];
  const a = new Auth({ url: 'https://x.supabase.co', key: 'sb_publishable_PUB', kv: store, fetchImpl: (async (u: string, i: RequestInit) => { seen.push({ url: u, key: (i.headers as Record<string, string>).apikey ?? null, body: String(i.body) }); return resp(200, tokenBody()); }) as never });
  const r = await a.signIn('ana@example.com', 'secreto-largo-1');
  assert.ok(r.ok); assert.equal(seen[0]!.url, 'https://x.supabase.co/auth/v1/token?grant_type=password'); assert.equal(seen[0]!.key, 'sb_publishable_PUB');
  const saved = store.m.get('arenaLegends.auth')!;
  assert.ok(saved.includes('"a1"') && !saved.includes('secreto-largo-1') && !saved.includes('ana@example.com'));
  assert.ok(new Auth({ url: 'x', key: 'k', kv: store }).signedIn, 'la sesión se recupera al reabrir');
});

test('errores de Supabase traducidos a códigos estables', async () => {
  const f = (status: number, body: unknown) => (async () => resp(status, body)) as never;
  const mk = (status: number, body: unknown): Auth => new Auth({ url: 'https://x.supabase.co', key: 'k', kv: null, fetchImpl: f(status, body) });
  assert.deepEqual(await mk(400, { error_code: 'invalid_credentials' }).signIn('a@b.co', 'x'), { ok: false, code: 'invalid_credentials' });
  assert.deepEqual(await mk(400, { error_code: 'email_not_confirmed' }).signIn('a@b.co', 'x'), { ok: false, code: 'email_not_confirmed' });
  assert.deepEqual(await mk(422, { error_code: 'user_already_exists' }).signUp('a@b.co', '12345678'), { ok: false, code: 'user_already_exists' });
  assert.deepEqual(await mk(429, {}).signIn('a@b.co', 'x'), { ok: false, code: 'rate_limit' });
  assert.deepEqual(await mk(500, 'raro').signIn('a@b.co', 'x'), { ok: false, code: 'unknown' });
  const down = new Auth({ url: 'https://x.supabase.co', key: 'k', kv: null, fetchImpl: (async () => { throw new Error('red'); }) as never });
  assert.deepEqual(await down.signIn('a@b.co', 'x'), { ok: false, code: 'network' });
  assert.deepEqual(await down.signIn('malo', 'x'), { ok: false, code: 'bad_email' });
  assert.deepEqual(await down.signUp('a@b.co', 'corta'), { ok: false, code: 'weak_password' });
});

test('registro con confirmación de correo: sin sesión hasta confirmar', async () => {
  const a = new Auth({ url: 'https://x.supabase.co', key: 'k', kv: kv(), fetchImpl: (async () => resp(200, { id: UID, email: 'a@b.co' })) as never });
  const r = await a.signUp('a@b.co', '12345678');
  assert.ok(r.ok && r.d === null); assert.ok(!a.signedIn);
});

test('el token se renueva antes de vencer y una sesión revocada se borra', async () => {
  let now = 1_000_000; let calls = 0; let revoke = false;
  const store = kv();
  const a = new Auth({ url: 'https://x.supabase.co', key: 'k', kv: store, now: () => now, fetchImpl: (async (u: string) => {
    calls++;
    if (u.includes('grant_type=refresh_token')) return revoke ? resp(400, { error_code: 'refresh_token_not_found' }) : resp(200, tokenBody(2));
    return resp(200, tokenBody(1, 3600));
  }) as never });
  await a.signIn('a@b.co', '12345678');
  assert.equal(await a.token(), 'a1'); assert.equal(calls, 1, 'vigente: no pide nada');
  now += 3_560_000;                                     // faltan 40 s
  assert.equal(await a.token(), 'a2'); assert.equal(calls, 2);
  now += 3_560_000; revoke = true;
  assert.equal(await a.token(), null); assert.ok(!a.signedIn && !store.m.has('arenaLegends.auth'));
});

test('cerrar sesión borra todo aunque falle la red', async () => {
  const store = kv();
  const a = new Auth({ url: 'https://x.supabase.co', key: 'k', kv: store, fetchImpl: (async (u: string) => { if (u.includes('logout')) throw new Error('sin red'); return resp(200, tokenBody()); }) as never });
  await a.signIn('a@b.co', '12345678'); assert.ok(store.m.has('arenaLegends.auth'));
  await a.signOut(); assert.ok(!a.signedIn && !store.m.has('arenaLegends.auth'));
});
