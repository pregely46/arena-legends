/**
 * Proxy WebSocket con latencia y jitter (sólo para pruebas/medición): reenvía mensajes en ambos sentidos con retardo de ida
 * `oneWayMs` ± `jitterMs`, SIN reordenar (como TCP: un mensaje no puede llegar antes que uno anterior).
 * Uso: const p = await startProxy(urlServidor, { oneWayMs: 110, jitterMs: 25 }); clientes → p.url
 */
import http from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';

export interface ProxyOpts { oneWayMs: number; jitterMs: number; /** probabilidad por mensaje de una detención de `stallMs` (ráfaga de pérdida/retransmisión) */ stallPct?: number; stallMs?: number }
export interface Proxy { url: string; port: number; close(): Promise<void>; setOpts(o: Partial<ProxyOpts>): void }

export async function startProxy(upstream: string, o: ProxyOpts, port = 0): Promise<Proxy> {
  const opts = { stallPct: 0, stallMs: 0, ...o };
  // /health por HTTP sin retardo (el cliente despierta al servidor con eso antes de abrir el WebSocket); el resto de rutas no existen
  const httpUp = upstream.replace(/^ws/, 'http');
  const srv = http.createServer((req, res) => {
    fetch(httpUp + (req.url ?? '/'), { headers: req.headers.origin ? { origin: req.headers.origin } : {} })
      .then(async r => { res.writeHead(r.status, Object.fromEntries(r.headers.entries())); res.end(Buffer.from(await r.arrayBuffer())); })
      .catch(() => { res.writeHead(502); res.end(); });
  });
  const wss = new WebSocketServer({ server: srv, perMessageDeflate: false });
  await new Promise<void>(r => srv.listen(port, '127.0.0.1', () => r()));
  wss.on('connection', (c, req) => {
    const up = new WebSocket(upstream, { headers: req.headers.origin ? { origin: req.headers.origin } : {}, perMessageDeflate: false });
    const pipe = (from: WebSocket, to: WebSocket): (() => void) => {
      let lastDue = 0;
      from.on('message', (d, bin) => {
        let delay = opts.oneWayMs + (Math.random() * 2 - 1) * opts.jitterMs;
        if (opts.stallPct && Math.random() * 100 < opts.stallPct) delay += opts.stallMs;
        const due = Math.max(lastDue, Date.now() + Math.max(0, delay)); lastDue = due;
        setTimeout(() => { if (to.readyState === 1) to.send(d, { binary: bin }); }, due - Date.now());
      });
      return () => undefined;
    };
    const queue: [Buffer, boolean][] = [];
    up.on('open', () => { for (const [d, b] of queue) up.send(d, { binary: b }); queue.length = 0; });
    // cliente → servidor (encola hasta que el servidor esté abierto)
    let lastDueUp = 0;
    c.on('message', (d, bin) => {
      const delay = opts.oneWayMs + (Math.random() * 2 - 1) * opts.jitterMs + (opts.stallPct && Math.random() * 100 < opts.stallPct ? opts.stallMs : 0);
      const due = Math.max(lastDueUp, Date.now() + Math.max(0, delay)); lastDueUp = due;
      setTimeout(() => { const b = Buffer.isBuffer(d) ? d : Buffer.from(d as ArrayBuffer); if (up.readyState === 1) up.send(b, { binary: bin }); else if (up.readyState === 0) queue.push([b, bin]); }, due - Date.now());
    });
    pipe(up, c);
    c.on('close', () => { try { up.close(); } catch { /* */ } });
    up.on('close', () => { try { c.close(); } catch { /* */ } });
    up.on('error', () => { try { c.close(); } catch { /* */ } });
    c.on('error', () => { try { up.close(); } catch { /* */ } });
  });
  const p = (srv.address() as { port: number }).port;
  return { url: `ws://127.0.0.1:${p}`, port: p, setOpts: x => Object.assign(opts, x), close: () => new Promise<void>(r => { for (const c of wss.clients) c.terminate(); wss.close(() => { srv.closeAllConnections?.(); srv.close(() => r()); }); }) };
}
