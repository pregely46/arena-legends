/**
 * Simulador local de Supabase para pruebas de integración: habla el MISMO protocolo HTTP que usa el servidor
 * (POST /rest/v1/rpc/<función> con la clave en «apikey», GET /auth/v1/user con el token del jugador) pero ejecuta
 * las MIGRACIONES REALES en un PostgreSQL local, como rol service_role. No es Supabase: no prueba la red ni sus límites.
 */
import http from 'node:http';
import { execFileSync, } from 'node:child_process';
import { randomUUID } from 'node:crypto';

export interface Shim { users: Map<string, { id: string; pass: string; confirmed: boolean }>; confirmEmail: boolean; mails: string[]; url: string; close(): void; calls: { path: string; key: string | undefined }[]; fail: boolean; sql(q: string): string }
export function startShim(sock: string, port: number, secretKey: string, publishableKey: string): Promise<Shim> {
  const psql = (q: string, role = 'service_role'): string => execFileSync('psql', ['-h', sock, '-p', String(port), '-U', 'postgres', '-d', 'arena', '-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1'], { input: `set role ${role};\n${q}`, encoding: 'utf8' }).trim();
  const lit = (v: unknown): string => v === null || v === undefined ? 'null' : typeof v === 'number' || typeof v === 'boolean' ? String(v) : `$q$${typeof v === 'string' ? v : JSON.stringify(v)}$q$`;
  const calls: Shim['calls'] = []; let fail = false; const users: Shim['users'] = new Map(); const mails: string[] = []; let confirmEmail = false;
  const srv = http.createServer((req, res) => {
    let body = ''; req.on('data', d => body += d);
    req.on('end', () => {
      const key = req.headers.apikey as string | undefined; calls.push({ path: req.url ?? '', key });
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'apikey,authorization,content-type,x-client-info', 'access-control-allow-methods': 'GET,POST,OPTIONS' };
      const send = (code: number, o: unknown): void => { res.writeHead(code, { 'content-type': 'application/json', ...cors }); res.end(JSON.stringify(o)); };
      if (req.method === 'OPTIONS') { res.writeHead(204, cors); res.end(); return; }
      if (fail) { send(503, { message: 'down' }); return; }
      try {
        if (req.url === '/auth/v1/user') {
          const tok = (req.headers.authorization ?? '').replace('Bearer ', '');
          const m = /^tok-([0-9a-f-]{36})$/.exec(tok);
          if (!m || key !== publishableKey) { send(401, { message: 'invalid' }); return; }
          psql(`reset role; insert into auth.users (id, email) values ('${m[1]}', '${m[1]!.slice(0, 8)}@x.test') on conflict do nothing;`, 'postgres');
          send(200, { id: m[1] }); return;
        }
        // --- Auth simulado (registro, ingreso, renovación, recuperación, cierre) ---
        const path = (req.url ?? '').split('?')[0];
        const j = (): Record<string, string> => { try { return JSON.parse(body || '{}') as Record<string, string>; } catch { return {}; } };
        const session = (id: string): unknown => ({ access_token: 'tok-' + id, refresh_token: 'ref-' + id, expires_in: 3600, token_type: 'bearer', user: { id } });
        if (path === '/auth/v1/signup') {
          const { email, password } = j();
          if (!email || !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(email)) { send(400, { error_code: 'validation_failed', msg: 'Unable to validate email address: invalid format' }); return; }
          if (!password || password.length < 6) { send(422, { error_code: 'weak_password', msg: 'Password should be at least 6 characters.' }); return; }
          if (users.has(email)) { send(422, { error_code: 'user_already_exists', msg: 'User already registered' }); return; }
          const id = randomUUID(); users.set(email, { id, pass: password, confirmed: !confirmEmail });
          if (confirmEmail) { mails.push(email); send(200, { id, email }); return; }
          send(200, session(id)); return;
        }
        if (path === '/auth/v1/token') {
          const grant = /grant_type=(\w+)/.exec(req.url ?? '')?.[1];
          if (grant === 'password') {
            const { email, password } = j(); const u = users.get(email ?? '');
            if (!u || u.pass !== password) { send(400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' }); return; }
            if (!u.confirmed) { send(400, { error_code: 'email_not_confirmed', msg: 'Email not confirmed' }); return; }
            send(200, session(u.id)); return;
          }
          if (grant === 'refresh_token') { const m = /^ref-([0-9a-f-]{36})$/.exec(j().refresh_token ?? ''); if (!m) { send(400, { error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' }); return; } send(200, session(m[1]!)); return; }
        }
        if (path === '/auth/v1/recover') { mails.push('recover:' + (j().email ?? '')); send(200, {}); return; }
        if (path === '/auth/v1/logout') { send(204, {}); return; }
        const f = /^\/rest\/v1\/rpc\/(app_[a-z_]+)$/.exec(req.url ?? '');
        if (!f || key !== secretKey) { send(f ? 401 : 404, { message: 'no' }); return; }
        const args = JSON.parse(body || '{}') as Record<string, unknown>;
        const named = Object.entries(args).map(([k, v]) => `${k} => ${lit(v)}`).join(', ');
        const out = psql(`select to_json(public.${f[1]}(${named}));`).replace(/^SET\n?/, '');
        res.writeHead(200, { 'content-type': 'application/json' }); res.end(out || 'null');
      } catch (e) { send(400, { message: String((e as Error).message).slice(0, 80) }); }
    });
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r({
    url: `http://127.0.0.1:${(srv.address() as { port: number }).port}`, close: () => srv.close(), calls, users, mails,
    get confirmEmail() { return confirmEmail; }, set confirmEmail(v: boolean) { confirmEmail = v; },
    get fail() { return fail; }, set fail(v: boolean) { fail = v; }, sql: q => psql(q, 'postgres').replace(/^SET\n?/, ''),
  })));
}
