/**
 * Servidor online de ARENA LEGENDS (Node.js + ws). Un solo proceso:
 *   · HTTP: /health (estado real, sin secretos) y /.
 *   · WebSocket en la misma ruta: duelos autoritativos 1 contra 1.
 * Variables de entorno: ver .env.example y docs/ONLINE_V08.md.
 */
import http from 'node:http';
import { performance } from 'node:perf_hooks';
import { WebSocketServer } from 'ws';
import { PROTOCOL_VERSION } from '../src/net/protocol';
import { RULES } from '../src/sim/config';
import { Backend, GuestBackend } from './backend';
import { SupabaseBackend } from './supabase';
import { loadConfig, ServerConfig } from './config';
import { Hub } from './hub';
import { log, setLogLevel } from './log';
import { Ring } from '../src/net/metrics';

export interface Running { hub: Hub; cfg: ServerConfig; port: number; close(): Promise<void>; metrics(): Metrics }
export interface Metrics { ticks: number; avgTickUs: number; maxTickUs: number; lagMs: number; maxLagMs: number; rssMb: number; heapMb: number; cpuUserMs: number; cpuSysMs: number;
  /** Intervalo real entre pasadas del reloj con partidas activas (ideal 16,7 ms): p50/p99/máx (ms) y cuántas pasadas llegaron >25 ms tarde. */
  clock: { p50: number; p99: number; max: number; late: number; n: number } }

export async function startServer(cfgIn?: ServerConfig, backendIn?: import('./backend').Backend): Promise<Running> {
  let cfg = cfgIn;
  if (!cfg) {
    const { cfg: c, errors, warnings } = loadConfig();
    if (errors.length) { for (const e of errors) console.error('CONFIGURACIÓN: ' + e); throw new Error('Configuración inválida'); }
    for (const w of warnings) console.warn('AVISO: ' + w);
    cfg = c;
  }
  setLogLevel(cfg.logLevel);
  const backend: Backend = backendIn ?? (cfg.supabaseUrl && cfg.supabasePublishableKey && cfg.supabaseSecretKey
    ? new SupabaseBackend({ url: cfg.supabaseUrl, publishableKey: cfg.supabasePublishableKey, secretKey: cfg.supabaseSecretKey })
    : new GuestBackend());
  log.info('cuentas online:', backend.accounts ? 'activadas (Supabase)' : 'desactivadas (sólo invitados)');
  const hub = new Hub(cfg, backend);
  const startedAt = Date.now();
  const origins = new Set(cfg.allowedOrigins);
  const originOk = (o: string | undefined): boolean => (o ? origins.size === 0 ? cfg.env !== 'production' : origins.has(o) : cfg.allowNoOrigin);

  const m = { ticks: 0, sumUs: 0, maxUs: 0, lag: 0, maxLag: 0 };
  const gap = new Ring(); let lateLoops = 0;
  const cpu0 = process.cpuUsage();
  const metrics = (): Metrics => {
    const mu = process.memoryUsage(), cu = process.cpuUsage(cpu0);
    return { ticks: m.ticks, avgTickUs: m.ticks ? Math.round(m.sumUs / m.ticks) : 0, maxTickUs: Math.round(m.maxUs), lagMs: Math.round(m.lag * 10) / 10, maxLagMs: Math.round(m.maxLag * 10) / 10, rssMb: Math.round(mu.rss / 1048576), heapMb: Math.round(mu.heapUsed / 1048576), cpuUserMs: Math.round(cu.user / 1000), cpuSysMs: Math.round(cu.system / 1000), clock: { p50: Math.round(gap.pct(0.5) * 10) / 10, p99: Math.round(gap.pct(0.99) * 10) / 10, max: Math.round(gap.max * 10) / 10, late: lateLoops, n: gap.n } };
  };

  const server = http.createServer((req, res) => {
    const origin = req.headers.origin;
    const headers: Record<string, string> = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
    if (origin && originOk(origin)) { headers['access-control-allow-origin'] = origin; headers['vary'] = 'Origin'; }
    if (req.method === 'OPTIONS') { res.writeHead(204, { ...headers, 'access-control-allow-methods': 'GET', 'access-control-max-age': '600' }); res.end(); return; }
    const url = (req.url ?? '/').split('?')[0];
    if (url === '/health') {
      const st = hub.stats();
      res.writeHead(200, headers);
      res.end(JSON.stringify({ ok: !hub.closing, v: PROTOCOL_VERSION, game: '0.8', uptimeSec: Math.round((Date.now() - startedAt) / 1000), ...st, limits: { connections: cfg.maxConnections, matches: cfg.maxConcurrentMatches }, accounts: backend.accounts, tickHz: RULES.fixedDt ? Math.round(1 / RULES.fixedDt) : 60, snapshotEvery: cfg.snapshotEvery }));
      return;
    }
    if (url === '/metrics' && cfg.env !== 'production') { res.writeHead(200, headers); res.end(JSON.stringify({ ...metrics(), ...hub.stats(), counters: hub.counters })); return; }
    if (url === '/') { res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }); res.end('ARENA LEGENDS · servidor online\n'); return; }
    res.writeHead(404, headers); res.end('{"error":"not_found"}');
  });

  const wss = new WebSocketServer({ noServer: true, maxPayload: 8192, perMessageDeflate: false });
  server.on('upgrade', (req, socket, head) => {
    if (!originOk(req.headers.origin)) { socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); socket.destroy(); return; }
    const fwd = cfg!.trustProxy ? String(req.headers['x-forwarded-for'] ?? '').split(',')[0]!.trim() : '';
    const ip = fwd || req.socket.remoteAddress || 'unknown';
    (socket as import('node:net').Socket).setNoDelay?.(true);                 // sin algoritmo de Nagle: cada estado sale al instante (ws ya lo hace; se deja explícito)
    (socket as import('node:net').Socket).setKeepAlive?.(true, 20000);        // sondeo TCP: detecta antes conexiones muertas y mantiene vivos los NAT móviles
    wss.handleUpgrade(req, socket, head, ws => hub.accept(ws, ip));
  });

  // reloj del servidor: pasos fijos de 1/60 s sobre un reloj MONÓTONO (performance.now) con horario absoluto: cada paso se agenda por el instante
  // que le toca (no por «cuánto tardó el anterior»), así que un tirón se recupera simulando los pasos que faltan (hasta 8 por pasada). Si el atraso supera
  // 250 ms (proceso suspendido) se resincroniza en vez de acumular. El estado a los clientes se envía UNA vez por pasada, después de simular.
  const dtMs = RULES.fixedDt * 1000;
  const MAX_CATCHUP = 8, RESYNC_MS = 250;
  let last = performance.now(), next = last + dtMs, timer: NodeJS.Timeout | null = null, stopped = false;
  let lastSnapsOut = 0, lastSnapsOmitted = 0, lastLog = performance.now(), cpuLog = process.cpuUsage(), gapLog = new Ring(), lateLog = 0, resyncs = 0;
  const loop = (): void => {
    if (stopped) return;
    let now = performance.now();
    if (hub.hosts.size > 0) {   // deriva del reloj: sólo se mide con partidas activas (un servidor ocioso no importa)
      const g = now - last; gap.push(g); gapLog.push(g);
      if (g > dtMs + 25) { lateLoops++; lateLog++; }
    }
    last = now;
    let n = 0;
    const t0 = now;
    while (now >= next && n < MAX_CATCHUP) {
      next += dtMs; n++;
      for (const h of [...hub.hosts]) h.tick();
      now = performance.now();
    }
    if (n) for (const h of [...hub.hosts]) h.flush();
    now = performance.now();
    if (now - next > RESYNC_MS) { next = now + dtMs; resyncs++; }
    if (n) {
      const us = (now - t0) * 1000 / n;
      m.ticks += n; m.sumUs += us * n; m.maxUs = Math.max(m.maxUs, us);
    }
    m.lag = Math.max(0, now - next); m.maxLag = Math.max(m.maxLag, m.lag);
    timer = setTimeout(loop, Math.max(1, next - now));
    // una línea cada 30 s si hubo partidas: deriva del reloj y CPU del proceso (para ver en Render si el plan gratuito se queda corto)
    if (now - lastLog >= 30000) {
      if (gapLog.n > 0) {
        const cu = process.cpuUsage(cpuLog), el = now - lastLog;
        log.info('reloj', `${gapLog.n} pasadas`, `intervalo p50 ${Math.round(gapLog.pct(0.5) * 10) / 10} p99 ${Math.round(gapLog.pct(0.99) * 10) / 10} máx ${Math.round(gapLog.max)} ms (ideal ${Math.round(dtMs * 10) / 10})`, `tardías>25ms ${lateLog}`, `resincronizaciones ${resyncs}`, `partidas ${hub.hosts.size}`, `cpu ${Math.round(((cu.user + cu.system) / 1000 / el) * 1000) / 10}%`,
          `estados enviados ${Math.round(((hub.counters.snapsOut - lastSnapsOut) / (el / 1000) / Math.max(1, hub.hosts.size * 2)) * 10) / 10}/s por jugador (esperado ${Math.round((60 / cfg!.snapshotEvery) * 10) / 10})`, `omitidos por cola ${hub.counters.snapsOmitted - lastSnapsOmitted}`);
        lastSnapsOut = hub.counters.snapsOut; lastSnapsOmitted = hub.counters.snapsOmitted;
      }
      lastLog = now; cpuLog = process.cpuUsage(); gapLog = new Ring(); lateLog = 0; resyncs = 0;
    }
  };
  timer = setTimeout(loop, dtMs);
  const hb = setInterval(() => hub.heartbeat(), 5000);
  const sw = setInterval(() => hub.sweep(), 5000);
  hb.unref(); sw.unref();

  await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(cfg!.port, cfg!.host, () => resolve()); });
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : cfg.port;
  log.info(`servidor escuchando en ${cfg.host}:${port} (${cfg.env}); cuentas: ${backend.accounts ? 'sí' : 'no (sólo invitados)'}`);

  return {
    hub, cfg, port, metrics,
    async close(): Promise<void> {
      stopped = true; if (timer) clearTimeout(timer); clearInterval(hb); clearInterval(sw);
      hub.shutdown();
      await new Promise<void>(r => wss.close(() => r()));
      server.closeAllConnections?.();
      await new Promise<void>(r => server.close(() => r()));
    },
  };
}

// arranque directo (node server/dist/index.js); los tests importan startServer
const entry = process.argv[1] ?? '';
if (/server[\\/](dist[\\/])?index\.(js|cjs|mjs|ts)$/.test(entry) && !process.env.ARENA_NO_AUTOSTART) {
  startServer().then(run => {
    const stop = (sig: string): void => { log.info(`${sig}: cerrando…`); run.close().then(() => process.exit(0), () => process.exit(1)); setTimeout(() => process.exit(1), 8000).unref(); };
    process.on('SIGTERM', () => stop('SIGTERM')); process.on('SIGINT', () => stop('SIGINT'));
  }, e => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
}
