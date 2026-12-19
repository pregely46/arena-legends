/**
 * Entorno de desarrollo COMPLETO para pruebas de navegador de cuentas: PostgreSQL local (migraciones reales) + simulador de Supabase
 * + servidor de partidas real con SupabaseBackend. Imprime una línea JSON con las direcciones y queda activo hasta SIGTERM.
 * Incluye un control SÓLO de pruebas (GET /ko/<lado>) para terminar una partida por KO sin esperar a que dos humanos peleen.
 *   npx tsx tests/db/dev.ts <puertoServidor> <puertoControl>
 */
import http from 'node:http';
import { execSync } from 'node:child_process';
import { startServer } from '../../server/index';
import { loadConfig } from '../../server/config';
import { SupabaseBackend } from '../../server/supabase';
import { startShim } from './shim';

const SECRET = 'sb_secret_FALSA_secret', PUB = 'sb_publishable_FALSA_pub';
async function main(): Promise<void> {
  const [sock, port] = execSync('bash tests/db/pg.sh start', { encoding: 'utf8' }).trim().split(' ') as [string, string];
  const shim = await startShim(sock, Number(port), SECRET, PUB);
  const { cfg } = loadConfig({ NODE_ENV: 'test', LOG_LEVEL: 'silent', GUEST_COSMETICS: 'any' } as NodeJS.ProcessEnv);
  const s = await startServer({ ...cfg, port: Number(process.argv[2] ?? 8793), host: '127.0.0.1' }, new SupabaseBackend({ url: shim.url, publishableKey: PUB, secretKey: SECRET, timeoutMs: 4000 }));
  const ctl = http.createServer((req, res) => {
    res.setHeader('access-control-allow-origin', '*'); res.setHeader('content-type', 'application/json');
    const m = /^\/ko\/([01])$/.exec(req.url ?? '');
    if (m) { const h = [...s.hub.hosts][0]; if (h) { h.match.fighters[Number(m[1])]!.hp = 0; res.end('{"ok":true}'); } else res.end('{"ok":false}'); return; }
    if (req.url === '/confirm/on') { shim.confirmEmail = true; res.end('{}'); return; }
    if (req.url === '/confirm/off') { shim.confirmEmail = false; res.end('{}'); return; }
    if (req.url === '/mails') { res.end(JSON.stringify(shim.mails)); return; }
    if (req.url === '/down/on') { shim.fail = true; res.end('{}'); return; }
    if (req.url === '/down/off') { shim.fail = false; res.end('{}'); return; }
    if (req.url?.startsWith('/sql/')) { try { res.end(JSON.stringify({ r: shim.sql(decodeURIComponent(req.url.slice(5))) })); } catch (e) { res.end(JSON.stringify({ err: String(e).slice(0, 100) })); } return; }
    res.end('{}');
  });
  ctl.listen(Number(process.argv[3] ?? 8794), '127.0.0.1', () => console.log(JSON.stringify({ server: `ws://127.0.0.1:${s.port}`, shim: shim.url, pub: PUB, ctl: Number(process.argv[3] ?? 8794) })));
  const stop = (): void => { void s.close().finally(() => { shim.close(); execSync('bash tests/db/pg.sh stop'); process.exit(0); }); };
  process.on('SIGTERM', stop); process.on('SIGINT', stop);
}
void main();
